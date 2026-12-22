import { createFileRoute } from '@tanstack/react-router';
import { GameScreen } from '../components/GameScreen';

export const Route = createFileRoute('/')({
  ssr: false,
  head: () => ({
    meta: [
      { title: 'Barrel Breakout' },
      { name: 'description', content: 'A 3D lane-runner shooter: grow your squad, break barrels for 32 weapons, and bring down the Archdemon.' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
    ],
  }),
  component: GameScreen,
});
