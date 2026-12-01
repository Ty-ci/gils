import Eyebrow from '@/app/_components/Eyebrow'
import LinkCard from '@/app/_components/LinkCard'
import Section from '@/app/_components/Section'
import { site } from '@/lib/site'

const Home = () => (
  <Section py="py-16 md:py-24" labelledBy="hero-title">
    <div className="max-w-2xl">
      <Eyebrow>Súkromný web</Eyebrow>
      <h1 id="hero-title" className="mt-5 text-h1 font-bold max-md:text-[2.125rem]/[1.15]">
        {site.name}
      </h1>
      <p className="mt-6 max-w-[65ch] text-lead text-pretty">{site.description}</p>
    </div>

    <div className="mt-12 grid gap-6 md:grid-cols-2">
      <LinkCard href="/rodina" title="Rodinná kronika">
        Rodokmeň, príbehy, fotky a nahrávky z rozhovorov s rodinou, časová os a mapa, kde sme žili.
      </LinkCard>
    </div>
  </Section>
)

export default Home
