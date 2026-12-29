import { useEffect } from 'react';
import { BranchCard } from '../sections/BranchCard';
import { BrandLinks } from '../sections/BrandLinks';
import { CategoryLinks } from '../sections/CategoryLinks';
import { FeaturedProducts } from '../sections/FeaturedProducts';
import { HomeHero } from '../sections/HomeHero';
import { HowToOrder } from '../sections/HowToOrder';
import { Testimonials } from '../sections/Testimonials';

export function HomePage() {
  useEffect(() => {
    document.title = 'Buda Belleza — Tintes, cuidado capilar y belleza profesional';
  }, []);

  return (
    <>
      <HomeHero />
      <CategoryLinks />
      <FeaturedProducts />
      <div className="flex flex-col gap-10 pt-10 pb-6 sm:gap-16 sm:pt-16 sm:pb-10">
        <BrandLinks />
        <HowToOrder />
        <Testimonials />
        <BranchCard />
      </div>
    </>
  );
}
