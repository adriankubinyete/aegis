import { cn } from "@/lib/utils";

export const Table = ({ className, ...p }: React.ComponentProps<"table">) => (
  <div className="w-full overflow-x-auto">
    <table className={cn("w-full text-left text-sm", className)} {...p} />
  </div>
);
export const TableHeader = (p: React.ComponentProps<"thead">) => <thead className="border-b" {...p} />;
export const TableBody = (p: React.ComponentProps<"tbody">) => <tbody className="[&_tr]:border-b [&_tr:last-child]:border-0" {...p} />;
export const TableRow = (p: React.ComponentProps<"tr">) => <tr {...p} />;
export const TableHead = ({ className, ...p }: React.ComponentProps<"th">) => (
  <th className={cn("h-9 px-2 text-xs font-medium text-muted-foreground", className)} {...p} />
);
export const TableCell = ({ className, ...p }: React.ComponentProps<"td">) => (
  <td className={cn("px-2 py-2 align-middle", className)} {...p} />
);
