"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { logoutAction } from "@/lib/actions/auth";
import { Logo } from "@/components/logo";
import type { Actor } from "@/lib/types";

const SIDEBAR_LINKS = [{ href: "/games", label: "Ecological Games", icon: "games" }] as const;

const LINKS = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/classes", label: "Classes & Library", icon: "classes" },
  { href: "/systems", label: "Browse Systems", icon: "systems" },
  { href: "/instructionals", label: "Instructionals", icon: "instructionals" },
  { href: "/techniques", label: "All Techniques", icon: "techniques" },
] as const;

export function Shell({
  siteName,
  user,
  collapsedDefault,
  children,
}: {
  siteName: string;
  user: Actor | null;
  collapsedDefault: boolean;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(collapsedDefault);
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [path]);

  function active(href: string) {
    return path === href || path.startsWith(`${href}/`);
  }

  return (
    <div className={collapsed ? "shell collapsed" : "shell"}>
      <aside className="sidebar">
        <Link href="/dashboard" className="brand">
          <Logo />
          <span className="brand-copy">
            <strong>{siteName}</strong>
            <span>Teaching journal</span>
          </span>
        </Link>
        <nav className="nav" aria-label="Primary">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={active(link.href) ? "nav-link active" : "nav-link"}
              aria-label={link.label}
              data-label={link.label}
            >
              <Mark name={link.icon} />
              <span>{link.label}</span>
            </Link>
          ))}
          {SIDEBAR_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={active(link.href) ? "nav-link active" : "nav-link"}
              aria-label={link.label}
              data-label={link.label}
            >
              <Mark name={link.icon} />
              <span>{link.label}</span>
            </Link>
          ))}
          {user?.role === "admin" ? (
            <Link href="/admin" className={active("/admin") ? "nav-link active" : "nav-link"} aria-label="Admin / Settings" data-label="Admin / Settings">
              <Mark name="admin" />
              <span>Admin / Settings</span>
            </Link>
          ) : null}
        </nav>
        <div className="sidebar-foot">
          <button
            className="nav-link"
            type="button"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            data-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => {
              const next = !collapsed;
              setCollapsed(next);
              document.cookie = `sidebar=${next ? "1" : "0"}; path=/; max-age=31536000`;
            }}
          >
            <Mark name={collapsed ? "expand" : "collapse"} />
            <span className="collapse-label">{collapsed ? "Expand" : "Collapse sidebar"}</span>
          </button>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <SearchBox />
          {user ? (
            <div className="row">
              <Link className="user-chip" href="/account">
                {user.name}
              </Link>
              <form action={logoutAction}>
                <button className="btn btn-ghost btn-small" type="submit">
                  Sign out
                </button>
              </form>
            </div>
          ) : (
            <Link className="btn btn-small" href="/login">
              Sign in
            </Link>
          )}
        </header>
        <div className="content" id="content">
          {children}
        </div>
      </div>
      <nav className="bottom-nav" aria-label="Mobile">
        {LINKS.map((link) => (
          <Link key={link.href} href={link.href} className={active(link.href) ? "active" : ""}>
            <Mark name={link.icon} />
            <span>{link.label.split(" ")[0]}</span>
          </Link>
        ))}
        <button type="button" onClick={() => setMenu(true)}>
          <Mark name="more" />
          More
        </button>
      </nav>
      {menu ? (
        <div className="drawer" onClick={() => setMenu(false)}>
          <nav onClick={(event) => event.stopPropagation()}>
            <strong>More</strong>
            <Link href="/games">Ecological Games</Link>
            {user?.role === "admin" ? <Link href="/admin">Admin / Settings</Link> : null}
            {user ? <Link href="/account">Your account</Link> : <Link href="/login">Sign in</Link>}
            {user ? (
              <form action={logoutAction}>
                <button className="btn btn-ghost" type="submit">
                  Sign out
                </button>
              </form>
            ) : null}
          </nav>
        </div>
      ) : null}
    </div>
  );
}

function Mark({ name }: { name: "dashboard" | "classes" | "systems" | "instructionals" | "techniques" | "games" | "admin" | "collapse" | "expand" | "more" }) {
  const common = {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (name === "dashboard") {
    return (
      <svg {...common}>
        <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
        <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
      </svg>
    );
  }
  if (name === "games") {
    return (
      <svg {...common}>
        <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
        <circle cx="8.5" cy="8.5" r="1.2" />
        <circle cx="15.5" cy="15.5" r="1.2" />
        <circle cx="12" cy="12" r="1.2" />
      </svg>
    );
  }
  if (name === "classes") {
    return (
      <svg {...common}>
        <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
        <path d="M3.5 10h17" />
        <path d="M8 3.5v4M16 3.5v4" />
      </svg>
    );
  }
  if (name === "systems") {
    return (
      <svg {...common}>
        <path d="M12 3.5 20 8 12 12.5 4 8 12 3.5z" />
        <path d="M4 12.2 12 16.7 20 12.2" />
        <path d="M4 16.4 12 20.9 20 16.4" />
      </svg>
    );
  }
  if (name === "instructionals") {
    return (
      <svg {...common}>
        <path d="M5 5.5h6.2v13H7.2A2.2 2.2 0 0 1 5 16.3V5.5z" />
        <path d="M11.2 5.5H19v10.8a2.2 2.2 0 0 1-2.2 2.2h-5.6v-13z" />
        <path d="M11.2 5.5v13" />
      </svg>
    );
  }
  if (name === "techniques") {
    return (
      <svg {...common}>
        <rect x="3.5" y="5" width="17" height="14" rx="2" />
        <path d="M10 9.2v5.6l5-2.8-5-2.8z" />
      </svg>
    );
  }
  if (name === "admin") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="3" />
        <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M5.8 5.8l1.6 1.6M16.6 16.6l1.6 1.6M18.2 5.8l-1.6 1.6M7.4 16.6l-1.6 1.6" />
      </svg>
    );
  }
  if (name === "expand") {
    return (
      <svg {...common}>
        <path d="M9 6.5 15 12 9 17.5" />
      </svg>
    );
  }
  if (name === "more") {
    return (
      <svg {...common}>
        <circle cx="6" cy="12" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="18" cy="12" r="1.2" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M15 6.5 9 12l6 5.5" />
    </svg>
  );
}

function SearchBox() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hits, setHits] = useState<{ techniques: { id: string; name: string; slug: string; summary: string }[]; classes: { id: string; title: string; classDate: string }[] }>({ techniques: [], classes: [] });
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key === "/" && target.tagName !== "INPUT" && target.tagName !== "TEXTAREA") {
        event.preventDefault();
        document.getElementById("global-search")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (q.trim().length < 2) {
      setHits({ techniques: [], classes: [] });
      return;
    }
    const handle = window.setTimeout(async () => {
      const response = await fetch(`/api/search?q=${encodeURIComponent(q.trim())}`);
      if (response.ok) setHits(await response.json());
    }, 280);
    return () => window.clearTimeout(handle);
  }, [q]);

  const flat = [
    ...hits.techniques.map((item) => ({ href: `/techniques/${item.slug}`, label: item.name, meta: "Technique" })),
    ...hits.classes.map((item) => ({ href: `/classes/${item.id}`, label: item.title, meta: item.classDate })),
  ];

  return (
    <div className="search">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.5-3.5" />
      </svg>
      <input
        id="global-search"
        aria-label="Search techniques and classes"
        placeholder="Search techniques and classes"
        value={q}
        onChange={(event) => {
          setQ(event.target.value);
          setOpen(true);
          setIndex(0);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setIndex((value) => Math.min(value + 1, Math.max(flat.length - 1, 0)));
          }
          if (event.key === "ArrowUp") {
            event.preventDefault();
            setIndex((value) => Math.max(value - 1, 0));
          }
          if (event.key === "Enter" && flat[index]) {
            event.preventDefault();
            setOpen(false);
            router.push(flat[index].href);
          }
          if (event.key === "Escape") setOpen(false);
        }}
      />
      {open && q.trim().length >= 2 ? (
        <div className="search-pop" role="listbox">
          {flat.length === 0 ? <div className="hit meta">No matches yet. Try a technique name or a class title.</div> : null}
          {flat.map((item, itemIndex) => (
            <Link key={item.href} href={item.href} aria-selected={itemIndex === index} onClick={() => setOpen(false)}>
              <strong>{item.label}</strong>
              <div className="meta">{item.meta}</div>
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}
