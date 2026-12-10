import React, { useState } from "react";
import { Navigate, Route, Routes } from "react-router";
import Home from "./Home";
import Login from "./Login";
import { users } from "./testData";
import { AppProvider, useAppContext } from "./AppContext";
import WorkspaceLayout from "./WorkspaceLayout";
import "./style.css";

export default function App() {
  return (
    <AppProvider>
      <AppRoutes />
    </AppProvider>
  );
}

function AppRoutes() {
  const [selectedUser, setSelectedUser] = useState(users[0].key);
  const { user, signIn } = useAppContext();

  return (
    <Routes>
      <Route
        path="/"
        element={
          user ? (
            <Navigate to="/home" replace />
          ) : (
            <Login
              selectedUser={selectedUser}
              onSelectUser={setSelectedUser}
              onSignIn={signIn}
            />
          )
        }
      />
      <Route
        element={
          user ? (
            <WorkspaceLayout />
          ) : (
            <Navigate to="/" replace />
          )
        }
      >
        <Route path="/home" element={<Home />} />
      </Route>
      <Route path="*" element={<Navigate to={user ? "/home" : "/"} replace />} />
    </Routes>
  );
}
