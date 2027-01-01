import {
  BarChart3,
  Boxes,
  ClipboardList,
  House,
  Package,
  Receipt,
  Settings,
  Store,
  Tag,
  Truck,
  Users,
  Percent,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type WorkspaceDestination = {
  label: string;
  path: string;
  description: string;
  icon: LucideIcon;
  manager?: boolean;
};

export const home: WorkspaceDestination = {
  label: "Overview",
  path: "",
  icon: House,
  description: "See how your business is doing.",
};

export const settings: WorkspaceDestination[] = [
  {
    label: "Stores",
    path: "/stores",
    icon: Store,
    description: "Manage selling locations and who can use each one.",
    manager: true,
  },
  {
    label: "Team",
    path: "/staff",
    icon: Users,
    description: "Invite people and manage what they can do.",
    manager: true,
  },
  {
    label: "Taxes",
    path: "/taxes",
    icon: Percent,
    description: "Set up tax rates to assign to products.",
    manager: true,
  },
  {
    label: "Discounts",
    path: "/promotions",
    icon: Tag,
    description: "Set up offers and manage staff discount limits.",
    manager: true,
  },
];

export const navigation: { title: string; items: WorkspaceDestination[] }[] = [
  {
    title: "Sell",
    items: [
      {
        label: "Checkout",
        path: "/sales",
        icon: Store,
        description: "Scan products and take a cash payment.",
      },
      {
        label: "Sales history",
        path: "/sales/history",
        icon: Receipt,
        description: "Find sales, view receipts and look up returns.",
      },
      {
        label: "Customers",
        path: "/customers",
        icon: Users,
        description: "Find customer details and past purchases.",
      },
    ],
  },
  {
    title: "Manage stock",
    items: [
      {
        label: "Products",
        path: "/products",
        icon: Package,
        description: "Manage what you sell and how much it costs.",
      },
      {
        label: "Inventory",
        path: "/inventory",
        icon: Boxes,
        description: "Check stock and record deliveries or adjustments.",
      },
      {
        label: "Purchase orders",
        path: "/purchases",
        icon: ClipboardList,
        description: "Order stock and track deliveries.",
        manager: true,
      },
      {
        label: "Suppliers",
        path: "/suppliers",
        icon: Truck,
        description: "Find the businesses you buy stock from.",
      },
    ],
  },
  {
    title: "Run the business",
    items: [
      {
        label: "Reports",
        path: "/reports",
        icon: BarChart3,
        description: "See sales, refunds and stock changes by date.",
        manager: true,
      },
      {
        label: "Cash shifts",
        path: "/sales/shifts",
        icon: Wallet,
        description: "Open checkout for the day and count cash at close.",
      },
      {
        label: "Business settings",
        path: "/settings",
        icon: Settings,
        description: "Find stores, team access, taxes and discounts.",
        manager: true,
      },
    ],
  },
];

export function isWorkspaceManager(role: string) {
  return role === "owner" || role === "admin";
}

export function workspaceRoleName(role: string) {
  return role === "owner"
    ? "Owner"
    : role === "admin"
      ? "Manager"
      : "Team member";
}

export function workspaceLocation(relativePath: string) {
  const destinations = navigation.flatMap((group) => group.items);
  if (/^\/sales\/(?!history(?:\/|$)|shifts(?:\/|$)).+/.test(relativePath)) {
    return destinations.find(({ path }) => path === "/sales/history") ?? home;
  }
  const paths = [home, ...destinations, ...settings];
  return (
    paths
      .filter(
        ({ path }) =>
          relativePath === path ||
          (path && relativePath.startsWith(path + "/")),
      )
      .sort((a, b) => b.path.length - a.path.length)[0] ?? home
  );
}
