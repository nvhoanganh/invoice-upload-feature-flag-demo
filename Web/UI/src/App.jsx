import React, { useState } from "react";
import { Navigate, Route, Routes } from "react-router";
import Home from "./Home";
import Login from "./Login";
import { users } from "./testData";
import WorkspaceLayout from "./WorkspaceLayout";
import "./style.css";

export default function App() {
  const [selectedUser, setSelectedUser] = useState(users[0].key);
  const [user, setUser] = useState(null);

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
              onSignIn={setUser}
            />
          )
        }
      />
      <Route
        element={
          user ? (
            <WorkspaceLayout user={user} onSignOut={() => setUser(null)} />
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
