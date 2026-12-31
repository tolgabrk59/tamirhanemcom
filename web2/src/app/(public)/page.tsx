import HomeRedirect from '@/components/home/HomeRedirect'
import Hero from '@/components/home/Hero'
import Categories from '@/components/home/Categories'
import VehicleGuide from '@/components/home/VehicleGuide'
import AIRecommendation from '@/components/home/AIRecommendation'
import CommonProblems from '@/components/home/CommonProblems'
import ObdInfo from '@/components/home/ObdInfo'
import HowItWorks from '@/components/home/HowItWorks'
import Benefits from '@/components/home/Benefits'
import Testimonials from '@/components/home/Testimonials'
import CTA from '@/components/home/CTA'
import styles from './Home.module.css'

export default function HomePage() {
  return (
    <>
      <HomeRedirect />
      <Hero />
      <div className={styles.sections}>
        <Categories />
        <HowItWorks />
        <VehicleGuide />
        <AIRecommendation />
        <CommonProblems />
        <ObdInfo />
        <Benefits />
        <Testimonials />
        <CTA />
      </div>
    </>
  )
}
