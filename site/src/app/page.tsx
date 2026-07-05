import HeroSection from '@/components/sections/HeroSection';
import FeaturesSection from '@/components/sections/FeaturesSection';
import PopularPrivileges from '@/components/sections/PopularPrivileges';
import PopularCrates from '@/components/sections/PopularCrates';
import StatisticsSection from '@/components/sections/StatisticsSection';
import CommunitySection from '@/components/sections/CommunitySection';
import CTASection from '@/components/sections/CTASection';
import ParticleBackground from '@/components/ui/ParticleBackground';

export default function Home() {
  return (
    <>
      <ParticleBackground />
      <HeroSection />
      <StatisticsSection />
      <FeaturesSection />
      <PopularPrivileges />
      <PopularCrates />
      <CommunitySection />
      <CTASection />
    </>
  );
}
