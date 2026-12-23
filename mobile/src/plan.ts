export type Mode = 'push' | 'steady' | 'recovery';
export type Block = {
  id: string; title: string; subject: string; start: string;
  durationMinutes: number; completed: boolean;
};
export type Day = { label: string; date: string; sleepMinutes: number; studyMinutes: number };
export type Plan = {
  mode: Mode; stopTime: string; sleepGoalMinutes: number; blocks: Block[];
  week: Day[]; coach: string;
};
export type CheckIn = { sleepMinutes: number; energy: number; stress: number };

// This data is intentionally fictional. Production data is not used by this
// development build until native authentication and consent are implemented.
export const samplePlan: Plan = {
  mode: 'steady', stopTime: '9:45 PM', sleepGoalMinutes: 510,
  coach: "Focus on English first, then make a start on chemistry. Stop by 9:45 PM to protect your sleep.",
  blocks: [
    {id:'english', title:'Read chapters 7–8', subject:'English', start:'4:30 PM', durationMinutes:45, completed:false},
    {id:'chem', title:'Finish lab report', subject:'Chemistry', start:'5:25 PM', durationMinutes:45, completed:false},
    {id:'math', title:'Polynomial practice', subject:'Math', start:'7:00 PM', durationMinutes:30, completed:false},
  ],
  week: [
    {label:'MON', date:'19', sleepMinutes:510, studyMinutes:120},
    {label:'TUE', date:'20', sleepMinutes:480, studyMinutes:90},
    {label:'WED', date:'21', sleepMinutes:510, studyMinutes:100},
    {label:'THU', date:'22', sleepMinutes:435, studyMinutes:75},
    {label:'FRI', date:'23', sleepMinutes:570, studyMinutes:60},
    {label:'SAT', date:'24', sleepMinutes:540, studyMinutes:150},
    {label:'SUN', date:'25', sleepMinutes:510, studyMinutes:90},
  ],
};

export const remainingMinutes = (blocks: Block[]) =>
  blocks.reduce((total, block) => total + (block.completed ? 0 : block.durationMinutes), 0);

export const formatDuration = (minutes: number) =>
  minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ''}`;

export const markDone = (blocks: Block[], id: string) =>
  blocks.map(block => block.id === id ? {...block, completed: !block.completed} : block);

// Preview-only: production mode is always determined by the Python planner.
export function previewMode(checkIn: CheckIn): Mode {
  if (checkIn.sleepMinutes < 420 || checkIn.energy <= 2 || checkIn.stress >= 4) return 'recovery';
  if (checkIn.sleepMinutes >= 510 && checkIn.energy >= 4 && checkIn.stress <= 2) return 'push';
  return 'steady';
}
