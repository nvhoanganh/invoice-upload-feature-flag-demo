// Synthetic customer-review data. These are opaque demo registration keys.
export interface Staff { key: string; name: string; role: string; branchKeys: string[] }
export interface Option { key: string; name: string }
export const users: Staff[] = [
  { key: 'user-123', name: 'Alex Morgan', role: 'Operations executive', branchKeys: ['branch-a', 'branch-b'] },
  { key: 'user-456', name: 'Sam Taylor', role: 'Branch supervisor', branchKeys: ['branch-a', 'branch-b', 'branch-c'] },
];
export const branches: Option[] = [
  { key: 'branch-a', name: 'Branch A' }, { key: 'branch-b', name: 'Branch B' }, { key: 'branch-c', name: 'Branch C' },
];
export const consignees: Option[] = [
  { key: 'reg-consignee-a', name: 'Acme Distribution' },
  { key: 'reg-consignee-b', name: 'Northstar Retail' },
  { key: 'reg-consignee-c', name: 'Cedar Trading' },
];
export const consigners: Option[] = [
  { key: 'reg-consigner-a', name: 'Consigner A' }, { key: 'reg-consigner-b', name: 'Consigner B' },
];
