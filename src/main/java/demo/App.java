package demo;

import com.launchdarkly.sdk.LDContext;
import com.launchdarkly.sdk.server.*;
import com.launchdarkly.sdk.server.integrations.FileData;
import jakarta.servlet.http.HttpSession;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;

@SpringBootApplication
@RestController
public class App {
    public static void main(String[] args) { SpringApplication.run(App.class, args); }

    @Bean(destroyMethod="close")
    static LDClient ldClient() {
        String mode = System.getenv().getOrDefault("LD_MODE", "local");
        if (mode.equals("local")) {
            // Local SDK evaluations with a file data source; no network or analytics events.
            return new LDClient("local-fixture", new LDConfig.Builder()
                .dataSource(FileData.dataSource().classpathResources("flags.json"))
                .events(Components.noEvents()).build());
        }
        if (!mode.equals("real")) throw new IllegalArgumentException("LD_MODE must be local or real");
        String key = System.getenv("LAUNCHDARKLY_SDK_KEY");
        if (key == null || key.isBlank()) throw new IllegalArgumentException("Real mode requires LAUNCHDARKLY_SDK_KEY");
        return new LDClient(key);
    }

    private final LDClient client;
    public App(LDClient client) { this.client = client; }
    record Staff(String defaultBranch, Set<String> branches) {}
    record Booking(String owner, Set<String> branches, Set<String> consignees) {}
    record Selection(String consigneeId) {}
    record Login(String userId) {}
    record Branch(String branchId) {}
    static final Map<String,Staff> STAFF = Map.of(
        "staff-a", new Staff("branch-a", Set.of("branch-a", "branch-b", "branch-c")),
        "staff-b", new Staff("branch-b", Set.of("branch-b")));
    static final Map<String,Booking> BOOKINGS = Map.of(
        "booking-a", new Booking("staff-a", Set.of("branch-a", "branch-b"), Set.of("consignee-a", "consignee-b")),
        "booking-b", new Booking("staff-b", Set.of("branch-b"), Set.of("consignee-a")));
    // Registrations belong to destination consignees, never to branches.
    static final Map<String,String> REGISTRATIONS = Map.of("consignee-a", "reg-opaque-a", "consignee-b", "reg-opaque-b");

    static ResponseStatusException error(HttpStatus status, String message) { return new ResponseStatusException(status,message); }
    String user(HttpSession session) {
        String id = (String)session.getAttribute("user");
        if (id == null) throw error(HttpStatus.UNAUTHORIZED,"Sign in first");
        return id;
    }
    @PostMapping("/session")
    Map<String,Object> login(@RequestBody Login request, jakarta.servlet.http.HttpServletRequest http) {
        Staff staff = STAFF.get(request.userId());
        if (staff == null) throw error(HttpStatus.UNAUTHORIZED,"Unknown demo staff");
        HttpSession old = http.getSession(false);
        if (old != null) old.invalidate();
        HttpSession session = http.getSession(true);
        session.setAttribute("user",request.userId());
        session.setAttribute("branch",staff.defaultBranch());
        return Map.of("userId",request.userId(),"activeBranch",staff.defaultBranch(),"allowedBranches",staff.branches());
    }
    @PutMapping("/session/branch")
    Map<String,String> branch(@RequestBody Branch request, HttpSession session) {
        if (!STAFF.get(user(session)).branches().contains(request.branchId())) throw error(HttpStatus.FORBIDDEN,"Branch not assigned to staff");
        session.setAttribute("branch",request.branchId());
        return Map.of("activeBranch",request.branchId());
    }
    Booking booking(String id, HttpSession session) {
        String user = user(session);
        Booking b = BOOKINGS.get(id);
        if (b == null) throw error(HttpStatus.NOT_FOUND,"Unknown booking");
        if (!b.owner().equals(user) || !b.branches().contains((String)session.getAttribute("branch"))) throw error(HttpStatus.FORBIDDEN,"Booking not accessible for staff and active branch");
        return b;
    }
    boolean eligible(String id, HttpSession session) {
        Booking b = booking(id,session);
        String consignee = (String)session.getAttribute("consignee:"+id);
        if (consignee == null) return false;
        if (!b.consignees().contains(consignee)) return false;
        LDContext context = LDContext.multiBuilder()
            .add(LDContext.builder(user(session)).kind("user").build())
            .add(LDContext.builder((String)session.getAttribute("branch")).kind("branch").build())
            .add(LDContext.builder(REGISTRATIONS.get(consignee)).kind("gstin").build()).build();
        return client.boolVariation("upload-invoice", context, false);
    }
    @GetMapping("/bookings/{id}")
    Map<String,Object> view(@PathVariable String id, HttpSession session) {
        Booking b = booking(id,session);
        return Map.of("bookingId",id,"userId",user(session),"activeBranch",session.getAttribute("branch"),
            "consigneeId",Objects.toString(session.getAttribute("consignee:"+id),""),"availableConsignees",b.consignees(),"canUploadInvoice",eligible(id,session));
    }
    @PutMapping("/bookings/{id}/consignee")
    Map<String,Object> select(@PathVariable String id,@RequestBody Selection request,HttpSession session) {
        Booking b = booking(id,session);
        if (request.consigneeId() == null || request.consigneeId().isBlank()) session.removeAttribute("consignee:"+id);
        else {
            if (!b.consignees().contains(request.consigneeId())) throw error(HttpStatus.BAD_REQUEST,"Consignee not available for booking");
            session.setAttribute("consignee:"+id,request.consigneeId());
        }
        return view(id,session);
    }
    @PostMapping("/bookings/{id}/invoice")
    Map<String,String> upload(@PathVariable String id,HttpSession session) {
        if (!eligible(id,session)) throw error(HttpStatus.FORBIDDEN,"Invoice upload not eligible for current selection");
        return Map.of("status","simulated-upload-accepted","bookingId",id);
    }
}
