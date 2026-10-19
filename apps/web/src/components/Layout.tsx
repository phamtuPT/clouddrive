import { NavLink, Outlet } from "react-router";
import { QuotaBar } from "../features/quota/QuotaBar";

const NAV = [
  { to: "/", label: "Drive của tôi" },
  { to: "/shared", label: "Đã chia sẻ" },
  { to: "/trash", label: "Thùng rác" },
  { to: "/developer", label: "Developer" },
];

/** Bố cục kiểu Drive: thanh bên trái + nội dung. */
export function Layout() {
  return (
    <div className="flex min-h-screen">
      <aside className="flex w-60 flex-col gap-1 border-r border-gray-200 bg-white p-4">
        <h1 className="mb-4 text-xl font-semibold text-blue-600">CloudDrive</h1>
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/"}
            className={({ isActive }) =>
              `rounded-lg px-3 py-2 text-sm ${isActive ? "bg-blue-50 font-medium text-blue-700" : "hover:bg-gray-100"}`
            }
          >
            {item.label}
          </NavLink>
        ))}
        <div className="mt-auto">
          <QuotaBar />
        </div>
      </aside>
      <main className="flex-1 p-6">
        <Outlet />
      </main>
    </div>
  );
}
