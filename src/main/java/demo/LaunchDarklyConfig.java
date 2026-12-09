package demo;

import com.launchdarkly.sdk.server.LDClient;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class LaunchDarklyConfig {
  // One client for the application. Spring closes it on shutdown.
  @Bean(destroyMethod = "close")
  public LDClient ldClient() {
    String sdkKey = System.getenv("LAUNCHDARKLY_SDK_KEY");
    if (sdkKey == null || sdkKey.isBlank()) {
      throw new IllegalStateException("Set LAUNCHDARKLY_SDK_KEY before starting the app");
    }
    return new LDClient(sdkKey);
  }
}
