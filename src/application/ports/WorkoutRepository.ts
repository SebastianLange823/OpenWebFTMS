import type { Workout } from "../../domain/entities/Workout";

export interface WorkoutRepository {
  listWorkouts(): Promise<readonly Workout[]>;
  saveWorkout(workout: Workout): Promise<void>;
  deleteWorkout(workoutId: string): Promise<void>;
}
