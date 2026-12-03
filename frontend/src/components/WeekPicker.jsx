import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useSession } from "@/context/Session";
import { addDays, fmtDate, fromISO, mondayOf } from "@/lib/week";

export const WeekPicker = () => {
  const { week, setWeek } = useSession();
  const [open, setOpen] = useState(false);
  const isThis = week === mondayOf();
  return (
    <div className="flex items-center gap-1" data-testid="week-picker">
      <Button variant="outline" size="icon" className="h-11 w-11" aria-label="Previous week" onClick={() => setWeek(addDays(week, -7))} data-testid="week-prev-btn">
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" className="h-11 min-w-[11rem] tnum" data-testid="week-label-btn">
            <CalendarDays className="mr-2 h-4 w-4" /> w/c {fmtDate(week)}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            weekStartsOn={1}
            selected={fromISO(week)}
            defaultMonth={fromISO(week)}
            onSelect={(d) => {
              if (d) setWeek(mondayOf(d));
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
      <Button variant="outline" size="icon" className="h-11 w-11" aria-label="Next week" onClick={() => setWeek(addDays(week, 7))} data-testid="week-next-btn">
        <ChevronRight className="h-4 w-4" />
      </Button>
      {!isThis && (
        <Button variant="ghost" className="h-11" onClick={() => setWeek(mondayOf())} data-testid="week-today-btn">
          This week
        </Button>
      )}
    </div>
  );
};
