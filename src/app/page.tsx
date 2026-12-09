import DrivingHubApp from "@/components/DrivingHubApp";
import venuesData from "@/data/venues.json";
import programsData from "@/data/programs.json";
import eventsData from "@/data/events.json";
import type { CalendarEvent, Program, Venue } from "@/types/driving";

export default function HomePage() {
  return (
    <DrivingHubApp
      venues={venuesData as Venue[]}
      programs={programsData as Program[]}
      events={eventsData as CalendarEvent[]}
    />
  );
}
