import { loadBundledZwoWorkouts } from "../infrastructure/workouts/BundledZwoWorkoutLoader";
import { CockpitApp } from "./CockpitApp";

export default function HomePage() {
  const bundledWorkouts = loadBundledZwoWorkouts();
  return <CockpitApp bundledWorkouts={bundledWorkouts} />;
}
