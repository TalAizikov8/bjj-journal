import { AccountForms } from "@/components/account-forms";
import { signedInUser } from "@/lib/guard";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await signedInUser();
  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <div className="kicker">Account</div>
          <h1>{user.name}</h1>
          <p className="lead">You are signed in as {user.role === "admin" ? "an administrator" : user.role === "editor" ? "an instructor" : "a viewer"}.</p>
        </div>
      </header>
      <AccountForms name={user.name} email={user.email} />
    </div>
  );
}
