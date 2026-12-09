// Synthetic review data only: no customer names or registrations.
export const users = [
  {
    key: "user-123",
    name: "Alex Morgan",
    role: "Operations executive",
    branchKeys: ["branch-a", "branch-b"],
  },
  {
    key: "user-456",
    name: "Sam Taylor",
    role: "Branch supervisor",
    branchKeys: ["branch-a", "branch-b", "branch-c"],
  },
];
export const branches = [
  { key: "branch-a", name: "Branch A" },
  { key: "branch-b", name: "Branch B" },
  { key: "branch-c", name: "Branch C" },
];
export const consignees = [
  {
    key: "reg-consignee-a",
    name: "Acme Distribution",
  },
  {
    key: "reg-consignee-b",
    name: "Northstar Retail",
  },
  {
    key: "reg-consignee-c",
    name: "Cedar Trading",
  },
];

export const consigners = [
  { key: "reg-consigner-a", name: "Consigner A" },
  { key: "reg-consigner-b", name: "Consigner B" },
];
