import React from "react";
import { branches } from "./testData";
import { useAppContext } from "./AppContext";

export default function NavigationBar() {
  const { user, branch, setBranch, signOut } = useAppContext();
  const availableBranches = branches.filter((item) => user.branchKeys.includes(item.key));

  return (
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
        <button className="text-button" onClick={signOut}>
          Sign out
        </button>
      </div>
    </header>
  );
}
