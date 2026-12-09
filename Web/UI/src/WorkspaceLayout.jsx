import React, { useState } from "react";
import { Outlet } from "react-router";
import { branches } from "./testData";

export default function WorkspaceLayout({ user, onSignOut }) {
  const availableBranches = branches.filter((item) => user.branchKeys.includes(item.key));
  const [branch, setBranch] = useState(availableBranches[0].key);

  return (
    <div className="workspace">
      <header>
        <div className="brand">
          ▦ <span>Invoice Desk</span>
        </div>
        <label className="branch-label">
          Active branch
          <select
            aria-label="Active branch"
            value={branch}
            onChange={(event) => setBranch(event.target.value)}
          >
            {availableBranches.map((item) => (
              <option key={item.key} value={item.key}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <div className="account">
          <span className="avatar">
            {user.name
              .split(" ")
              .map((part) => part[0])
              .join("")}
          </span>
          <div>
            <strong>{user.name}</strong>
            <small>{user.role}</small>
          </div>
          <button className="text-button" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </header>
      <main className="content">
        <Outlet context={{ user, branch }} />
        <footer>
          Invoice Desk <span>React + server validation · synthetic data</span>
        </footer>
      </main>
    </div>
  );
}
