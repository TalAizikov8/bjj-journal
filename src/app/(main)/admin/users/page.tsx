import Link from "next/link";
import { updateAccessAction } from "@/lib/actions/auth";
import { NewPersonForm } from "@/components/new-person-form";
import { adminContext } from "@/lib/guard";
import { listUsers } from "@/lib/services/users";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  await adminContext();
  const users = listUsers();
  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <div className="kicker">People</div>
          <h1>Who can open the journal</h1>
          <p className="lead">Administrators manage the shelves. Instructors write classes and techniques. Viewers can read published work.</p>
        </div>
      </header>
      <Link href="/admin">Back to settings</Link>
      <table className="table">
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Access</th></tr></thead>
        <tbody>
          {users.map((person) => (
            <tr key={person.id}>
              <td>{person.name}</td>
              <td>{person.email}</td>
              <td>
                <form action={updateAccessAction} className="row">
                  <input type="hidden" name="userId" value={person.id} />
                  <select className="select" name="role" defaultValue={person.role} aria-label={`Role for ${person.name}`}>
                    <option value="admin">Administrator</option>
                    <option value="editor">Instructor</option>
                    <option value="viewer">Viewer</option>
                  </select>
                  <select className="select" name="active" defaultValue={person.active ? "1" : "0"} aria-label={`Access for ${person.name}`}>
                    <option value="1">Active</option>
                    <option value="0">Disabled</option>
                  </select>
                  <button className="btn btn-small" type="submit">Save</button>
                </form>
              </td>
              <td>{person.active ? "Active" : "Disabled"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <NewPersonForm />
    </div>
  );
}
