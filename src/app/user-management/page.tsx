"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Users } from "lucide-react";
import { DashboardLayout } from "@/widgets/dashboard/DashboardLayout";
import { useCurrentUser } from "@/entities/user/model/useCurrentUser";
import { getUser, listUsers, type ManagedUser } from "@/features/users/api/users.api";

export default function UserManagementPage() {
  const router = useRouter();
  const currentUser = useCurrentUser();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<ManagedUser | null>(null);

  useEffect(() => {
    if (currentUser && currentUser.role !== "ADMIN") router.replace("/dashboard");
  }, [currentUser, router]);

  useEffect(() => {
    if (!currentUser || currentUser.role !== "ADMIN") return;
    let active = true;
    listUsers()
      .then(({ data }) => { if (active) setUsers(data); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load users."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [currentUser]);

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = users.filter((user) => `${user.displayName ?? ""} ${user.email} ${user.role}`.toLowerCase().includes(normalizedQuery));

  async function showDetails(id: string) {
    try { setSelectedUser((await getUser(id)).data); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load account details."); }
  }

  return <DashboardLayout><div className="mx-auto max-w-6xl">
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-medium text-[#5875ef]">Administration</p><h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-900">User management</h1><p className="mt-2 text-sm text-slate-500">View account details and assigned roles.</p></div><div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-500"><Users size={17}/>{users.length} accounts</div></div>
    <div className="mb-4 flex max-w-md items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5"><Search size={17} className="text-slate-400"/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, email, or role" className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-slate-400" aria-label="Search users"/></div>
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {loading ? <div className="p-8 text-sm text-slate-500">Loading accounts…</div> : error ? <div role="alert" className="p-8 text-sm text-red-600">{error}</div> : filtered.length === 0 ? <div className="p-8 text-sm text-slate-500">No matching accounts.</div> : <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3.5 font-semibold">Name</th><th className="px-5 py-3.5 font-semibold">Email</th><th className="px-5 py-3.5 font-semibold">Role</th><th className="px-5 py-3.5 font-semibold">Status</th><th className="px-5 py-3.5 font-semibold">Created</th></tr></thead><tbody className="divide-y divide-slate-100">{filtered.map((user) => <tr key={user.id} className="hover:bg-slate-50/70"><td className="px-5 py-4"><button type="button" onClick={() => void showDetails(user.id)} className="font-medium text-[#4967d8] hover:underline">{user.displayName || "View account"}</button></td><td className="px-5 py-4 text-slate-600">{user.email}</td><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${user.role === "ADMIN" ? "bg-violet-50 text-violet-700" : "bg-blue-50 text-blue-700"}`}>{user.role}</span></td><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${user.emailVerifiedAt ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{user.emailVerifiedAt ? "Verified" : "Unverified"}</span></td><td className="px-5 py-4 text-slate-500">{new Date(user.createdAt).toLocaleDateString()}</td></tr>)}</tbody></table></div>}
    </div>
    {selectedUser && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/30 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedUser(null); }}><section role="dialog" aria-modal="true" aria-labelledby="account-detail-title" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"><div className="flex items-start justify-between"><div><p className="text-sm font-medium text-[#5875ef]">Account details</p><h2 id="account-detail-title" className="mt-1 text-xl font-semibold">{selectedUser.displayName || "Unnamed user"}</h2></div><button type="button" onClick={() => setSelectedUser(null)} className="rounded-lg px-3 py-1 text-slate-500 hover:bg-slate-100" aria-label="Close account details">✕</button></div><dl className="mt-6 grid grid-cols-[120px_1fr] gap-x-4 gap-y-4 text-sm"><dt className="text-slate-500">Email</dt><dd className="break-all text-slate-800">{selectedUser.email}</dd><dt className="text-slate-500">Role</dt><dd className="font-medium text-slate-800">{selectedUser.role}</dd><dt className="text-slate-500">Status</dt><dd className="text-slate-800">{selectedUser.emailVerifiedAt ? "Verified" : "Unverified"}</dd><dt className="text-slate-500">Joined</dt><dd className="text-slate-800">{new Date(selectedUser.createdAt).toLocaleString()}</dd><dt className="text-slate-500">Updated</dt><dd className="text-slate-800">{new Date(selectedUser.updatedAt).toLocaleString()}</dd></dl></section></div>}
  </div></DashboardLayout>;
}
