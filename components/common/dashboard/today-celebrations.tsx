import { Cake, Heart, Phone } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

export type Celebration = {
  id: number;
  name: string;
  phone: string;
  birthday: boolean;
  anniversary: boolean;
};

const occasions = [
  { key: "birthday", title: "Today’s birthdays", Icon: Cake, color: "bg-violet-100 text-violet-700" },
  { key: "anniversary", title: "Today’s anniversaries", Icon: Heart, color: "bg-rose-100 text-rose-700" },
] as const;

export function TodayCelebrations({ customers }: { customers: Celebration[] | null }) {
  if (!customers) {
    return <p role="status" className="mb-5 text-sm text-muted-foreground">Today’s celebrations are unavailable.</p>;
  }

  return (
    <section aria-label="Today’s celebrations" className="mb-5 grid gap-4 md:grid-cols-2">
      {occasions.map(({ key, title, Icon, color }) => {
        const matches = customers.filter((customer) => customer[key]);
        return (
          <Card key={key} className="min-w-0 rounded-[1.75rem] border-slate-100 py-0 shadow-md shadow-purple-950/5">
            <CardContent className="p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <span className={`shrink-0 rounded-2xl p-3 ${color}`}>
                  <Icon className="size-5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 sm:text-base">{title}</h2>
                  {!matches.length && (
                    <p className="mt-0.5 text-sm text-slate-500">
                      {key === "birthday" ? "No birthdays today." : "No anniversaries today."}
                    </p>
                  )}
                </div>
                <Badge className={`ml-auto h-7 min-w-7 justify-center text-sm tabular-nums ${color}`}>
                  {matches.length}
                </Badge>
              </div>
              {matches.length > 0 && (
                <ul className="mt-3 max-h-52 divide-y border-t overflow-y-auto">
                  {matches.map(({ id, name, phone }) => (
                    <li key={id} className="flex items-center justify-between gap-3 py-3 last:pb-1">
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold text-slate-900">{name}</p>
                        <p className="mt-0.5 text-sm tabular-nums text-slate-500">
                          {phone.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2")}
                        </p>
                      </div>
                      <a
                        href={`tel:${phone}`}
                        aria-label={`Call ${name} at ${phone}`}
                        className={buttonVariants({
                          variant: "ghost",
                          className: `h-11 rounded-full px-4 hover:brightness-95 ${color}`,
                        })}
                      >
                        <Phone className="size-4" aria-hidden />
                        Call
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        );
      })}
    </section>
  );
}
