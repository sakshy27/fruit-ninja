'use client';

import dynamic from 'next/dynamic';

const FruitNinjaGame = dynamic(() => import('@/components/FruitNinjaGame'), {
  ssr: false,
});

export default function Home() {
  return <FruitNinjaGame />;
}
