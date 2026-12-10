import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { startLaunchDarklySession } from "./launchDarklySession";
import { branches, users } from "./testData";

const AppContext = createContext(null);
const storageKey = "invoice-desk-session";
// The browser SDK assigns a key to an anonymous context without one.
const anonymousContext = { kind: "user", anonymous: true };

// Build one shared targeting context from the current app selections.
function workspaceContext(workspace) {
  if (!workspace) return anonymousContext;
  return {
    kind: "multi",
    user: { key: workspace.user.key },
    branch: { key: workspace.branch },
    ...(workspace.consignee ? { gstin: { key: workspace.consignee } } : {}),
    ...(workspace.consigner ? { consignerGstin: { key: workspace.consigner } } : {}),
  };
}

function defaultBranch(user) {
  return branches.find((branch) => user.branchKeys.includes(branch.key)).key;
}

function restoreWorkspace() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    const user = users.find((staff) => staff.key === saved?.userKey);
    if (user) {
      const branch = user.branchKeys.includes(saved.branch) ? saved.branch : defaultBranch(user);
      return { user, branch, consignee: "", consigner: "" };
    }
  } catch {
    // A blocked storage API or an invalid value should still allow demo login.
  }
  return null;
}

export function AppProvider({ children }) {
  const [workspace, setWorkspace] = useState(restoreWorkspace);
  const [flagSession, setFlagSession] = useState(null);
  const [identification, setIdentification] = useState(null);
  const initialWorkspace = useRef(workspace);
  const user = workspace?.user ?? null;
  const branch = workspace?.branch;
  const signature = JSON.stringify(workspaceContext(workspace));
  const currentIdentification =
    identification?.session === flagSession && identification.signature === signature
      ? identification
      : null;
  const flagContext = currentIdentification?.ready ? signature : null;
  const flagStatus = flagSession
    ? currentIdentification?.status ?? "Checking availability…"
    : "Set VITE_LAUNCHDARKLY_CLIENT_SIDE_ID to connect";

  // Start one client for all routes. A restored session starts with its saved
  // user and branch; the login screen starts anonymously.
  useEffect(() => {
    const clientSideId = import.meta.env.VITE_LAUNCHDARKLY_CLIENT_SIDE_ID;
    if (!clientSideId) return;
    const session = startLaunchDarklySession(workspaceContext(initialWorkspace.current), clientSideId);
    setFlagSession(session);
    return () => session.close();
  }, []);

  // Update the shared SDK context once for all flag consumers.
  useEffect(() => {
    if (!flagSession) return;
    let active = true;
    const publish = (ready, status) => {
      if (active) setIdentification({ session: flagSession, signature, ready, status });
    };

    flagSession.identify(signature, () => active)
      .then(() => publish(true, "Connected"))
      .catch(() => publish(false, "Unable to connect to LaunchDarkly"));

    return () => {
      active = false;
    };
  }, [flagSession, signature]);

  useEffect(() => {
    try {
      if (user) {
        sessionStorage.setItem(storageKey, JSON.stringify({
          userKey: user.key,
          branch,
        }));
      } else {
        sessionStorage.removeItem(storageKey);
      }
    } catch {
      // Keep the current workspace usable when browser storage is unavailable.
    }
  }, [user, branch]);

  function signIn(user) {
    setWorkspace({ user, branch: defaultBranch(user), consignee: "", consigner: "" });
  }

  function setBranch(branch) {
    setWorkspace((current) => {
      if (!current?.user.branchKeys.includes(branch)) return current;
      return { ...current, branch };
    });
  }

  return (
    <AppContext.Provider
      value={{
        ...workspace,
        user,
        flagSession,
        flagContext,
        flagStatus,
        signIn,
        signOut: () => setWorkspace(null),
        setBranch,
        setConsignee: (consignee) => setWorkspace((current) => current && { ...current, consignee }),
        setConsigner: (consigner) => setWorkspace((current) => current && { ...current, consigner }),
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  return useContext(AppContext);
}
