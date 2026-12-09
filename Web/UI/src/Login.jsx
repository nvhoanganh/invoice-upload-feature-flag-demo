import React from "react";
import { users } from "./testData";

export default function Login({ selectedUser, onSelectUser, onSignIn }) {
  return (
    <main className="login">
      <div className="brand">
        ▦ <span>Invoice Desk</span>
      </div>
      <section className="login-card">
        <span className="eyebrow">STAFF WORKSPACE</span>
        <h1>
          Your branch.
          <br />
          Your next delivery.
        </h1>
        <p>Select a demo staff member to get started.</p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSignIn(users.find((item) => item.key === selectedUser));
          }}
        >
          <label htmlFor="staff">Staff member</label>
          <select
            id="staff"
            value={selectedUser}
            onChange={(event) => onSelectUser(event.target.value)}
          >
            {users.map((item) => (
              <option key={item.key} value={item.key}>
                {item.name}
              </option>
            ))}
          </select>
          <button className="primary" type="submit">
            Continue <span>→</span>
          </button>
        </form>
        <p className="small">Demo sign-in · predefined users</p>
      </section>
      <p className="login-footer">INVOICE OPERATIONS, SIMPLIFIED.</p>
    </main>
  );
}
