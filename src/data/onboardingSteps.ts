import type { ChoiceOption } from '../components/ChoiceStepScreen';

export interface StepConfig {
  step: 4 | 5 | 6 | 7;
  field: 'lastTime' | 'peakTime' | 'triggers' | 'motivation';
  mode: 'single' | 'multi';
  title: string;
  subtitle: string;
  note: string;
  ctaLabel?: string;
  options: ChoiceOption[];
}

export const ONBOARDING_STEPS_4_TO_7: StepConfig[] = [
  {
    step: 4,
    field: 'lastTime',
    mode: 'single',
    title: 'When was the last time?',
    subtitle: 'This sets your starting point on Day 1.',
    note: 'Every fresh start begins with today.',
    options: [
      { label: 'Today', meta: 'Day 0' },
      { label: 'Yesterday', meta: '1 day ago' },
      { label: '2–7 days ago', meta: 'Fresh start' },
      { label: 'More than a week ago', meta: 'Strong start' },
    ],
  },
  {
    step: 5,
    field: 'peakTime',
    mode: 'multi',
    title: 'When are urges usually strongest?',
    subtitle: 'Select all that apply — helps highlight high-risk hours.',
    note: 'Pick at least one time window to continue.',
    options: [
      { label: 'Late night / in bed' },
      { label: 'Early morning' },
      { label: 'Afternoon / alone at home' },
      { label: 'After work or study' },
    ],
  },
  {
    step: 6,
    field: 'triggers',
    mode: 'multi',
    title: 'What usually triggers the urge?',
    subtitle: 'Select all that apply so we can prepare the right support.',
    note: 'Pick at least one trigger to continue.',
    options: [
      { label: 'Boredom / nothing to do' },
      { label: 'Stress or anxiety' },
      { label: 'Loneliness' },
      { label: 'Social media scrolling' },
      { label: 'Trouble sleeping' },
    ],
  },
  {
    step: 7,
    field: 'motivation',
    mode: 'multi',
    title: 'What do you want to gain back most?',
    subtitle: "Select all that matter — we'll remind you whenever an urge hits.",
    note: 'Pick at least one reason to power your mission.',
    ctaLabel: 'See My Mission Plan',
    options: [
      { label: 'Mental clarity & better focus' },
      { label: 'Self-respect & confidence' },
      { label: 'Stronger real-life relationships' },
      { label: 'Faith or personal values' },
      { label: 'Control over my time & energy' },
    ],
  },
];
