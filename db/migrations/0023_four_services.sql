-- 0023_four_services.sql
-- The services section as the client finalised it (2026): four services in
-- place of the six earlier disciplines, with the client's final copy.
--
--   Real Estate Development                         /services/real-estate-development
--   Real Estate Investment & Strategic Partnerships /services/real-estate-investment
--   Land Acquisition, Land Banking & Land Development /services/land-development
--   Facilities, Property & Asset Management         /services/property-asset-management
--
-- A service page gains a `page` document for the copy the earlier columns had
-- no place for: the hero headline, section headings, button sets, the process
-- graphic's caption, the Project Passport™ callout and the closing band. Its
-- shape is owned by src/lib/schemas/services.ts (servicePage), which reads it
-- field by field, so a later field needs no migration and '{}' means "the
-- page's standard wording".
--
-- The four rows are written whole (an existing row with the same address takes
-- the new copy), and every other service is unpublished, not deleted: projects
-- tagged with an earlier discipline keep the tag, and an editor can publish one
-- again from the console. The copy is generated from app/services/services.ts,
-- the pages' fallback, so the two read the same.

ALTER TABLE services
  ADD COLUMN page JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD CONSTRAINT services_page_is_object CHECK (jsonb_typeof(page) = 'object');

-- A service an editor already created under one of these names, at another
-- address, is adopted rather than duplicated (names are unique): it moves to
-- the new address and keeps its id, so its project tags and page projects stay.
UPDATE services s
   SET slug = v.slug
  FROM (VALUES
    ('Real Estate Development', 'real-estate-development'),
    ('Real Estate Investment & Strategic Partnerships', 'real-estate-investment'),
    ('Land Acquisition, Land Banking & Land Development', 'land-development'),
    ('Facilities, Property & Asset Management', 'property-asset-management')
  ) AS v(name, slug)
 WHERE s.name = v.name
   AND s.slug <> v.slug
   AND NOT EXISTS (SELECT 1 FROM services x WHERE x.slug = v.slug);

INSERT INTO services (
  slug, name, description, standfirst, body, covers, deliverables, suited_to,
  process, benefits, informational, sort_order, published, meta_title,
  meta_description, page
) VALUES
(
  'real-estate-development',
  'Real Estate Development',
  'Residential, commercial and mixed-use properties built on quality, sustainability and smart technology.',
  'Residential, commercial and mixed-use properties that combine architectural quality, sound construction, sustainability and modern technology.',
  ARRAY[
    'A great property is defined by how well it serves the people who use it, how efficiently it performs and how well it holds its value. We start with careful research and a clear view of market needs, then coordinate design, engineering, materials and construction so that every decision supports the finished property and its future occupants.',
    'Buying a property is a major financial and personal commitment, and we plan and deliver with that responsibility in mind. We build for the future, considering how our properties will perform long after construction is complete.'
  ],
  ARRAY[
    'Residential: Apartments and penthouses, detached and semi-detached homes, townhouses, multi-family developments, gated estates and integrated communities.',
    'Commercial: Offices, retail and flexible business spaces designed around operations, accessibility and future adaptability.',
    'Mixed-use: Residential, commercial, retail and lifestyle functions planned as one connected environment.',
    'Sustainable: Climate-responsive design, natural light and ventilation, energy- and water-efficient systems, responsible materials and renewable energy where suitable.',
    'Smart and technology-enabled: Smart home systems, access control, energy monitoring and remote management, supported by Building Information Modelling (BIM) and digital project tools.',
    'Redevelopment and repositioning: Refurbishing, modernising and repositioning existing assets to improve performance and value.'
  ],
  '{}'::text[],
  '{}'::text[],
  '[{"title":"Plan","caption":"Due diligence","body":"Identify opportunities, run legal, technical, environmental and commercial due diligence, and test feasibility and financial viability."},{"title":"Design","caption":"Approvals","body":"Work with qualified architects, engineers and specialist consultants on coordinated designs, then secure planning, building and statutory approvals."},{"title":"Build","caption":"Construction","body":"Procure contractors and suppliers through structured processes, and monitor progress, workmanship, cost, safety and compliance."},{"title":"Verify","caption":"Commissioning","body":"Inspect, test and commission building systems before completion."},{"title":"Handover","caption":"Sales, support","body":"Manage sales, documentation, warranties, defects and the transition to occupancy."}]'::jsonb,
  '[{"title":"Designed around people","caption":"","body":"Comfort, privacy, convenience and everyday function come first."},{"title":"Quality built in","caption":"","body":"Quality checks run through design, procurement, construction, testing and handover."},{"title":"Sustainable ownership","caption":"","body":"We plan for energy use, maintenance and operating costs from the start."},{"title":"Technical excellence","caption":"","body":"Architecture, engineering, construction and commercial expertise work as one team."},{"title":"Innovation with purpose","caption":"","body":"We adopt technology only where it improves security, efficiency or building performance."},{"title":"Transparent development","caption":"","body":"Clear communication, documented processes and structured reporting throughout."}]'::jsonb,
  FALSE,
  10,
  TRUE,
  'Real Estate Development | CoBuilt Investment Partners',
  'Residential, commercial and mixed-use developments built on quality, sustainability and smart technology. Explore CoBuilt’s developments.',
  '{"headline":"Developing Exceptional Spaces. Creating Enduring Value.","cardAction":"Explore Real Estate Development","relatedSummary":"Thoughtfully designed residential, commercial and mixed-use properties.","heroActions":[{"label":"Explore Our Developments","href":"/projects"},{"label":"Speak to Our Team","href":"/contact#enquiry"}],"overviewTitle":"More Than Buildings. Places Built for Life.","scopeTitle":"What We Do","processTitle":"From Opportunity to Occupancy","processIntro":"Strategic planning, technical expertise and commercial discipline at every stage.","processCaption":"Project Passport™: milestone visibility at every stage","benefitsTitle":"Why Choose CoBuilt?","passportNote":"Project Passport™ gives authorised stakeholders structured visibility into development milestones, progress updates, verified documentation and quality information. Making relevant project information easier to access strengthens confidence and accountability throughout the journey.","projectsTitle":"Discover the Places We Are Creating","projectsBody":"See how thoughtful design, construction quality and responsible development come together across our portfolio: Completed Developments, Ongoing Developments and Upcoming Developments.","ctaTitle":"Your Next Property Should Be More Than an Address.","ctaBody":"Whether you are looking for your next home, a commercial property or a future development opportunity, we would welcome the chance to discuss your requirements. Discover properties developed with purpose, managed with care and built around long-term value.","ctaActions":[{"label":"Explore Our Properties","href":"/projects"},{"label":"Contact Our Team","href":"/contact#enquiry"}]}'::jsonb
),
(
  'real-estate-investment',
  'Real Estate Investment & Strategic Partnerships',
  'Disciplined research, due diligence and responsible capital for sustainable long-term value.',
  'We identify and evaluate real estate opportunities through disciplined research, comprehensive due diligence and financial analysis, then deploy capital responsibly to create assets that deliver sustainable long-term value.',
  ARRAY[
    'Good real estate investment starts with understanding. Before committing capital, we combine market research, rigorous due diligence and financial analysis, so each opportunity is judged on its fundamentals and its long-term potential.',
    'Because we also develop, build and manage property, we assess opportunities with a practical view of how they will be delivered and how they will perform once complete.'
  ],
  ARRAY[
    'Direct investment: We invest directly in real estate opportunities that we have researched and evaluated thoroughly.',
    'Strategic partnerships: We collaborate with partners through appropriately structured agreements that align objectives, responsibilities and governance.',
    'Opportunity evaluation: Research, due diligence and financial analysis inform every investment decision.',
    'Responsible capital deployment: We commit capital with a clear understanding of risks, requirements and long-term value.'
  ],
  '{}'::text[],
  '{}'::text[],
  '[{"title":"Research","caption":"Market, location","body":""},{"title":"Diligence","caption":"Legal, technical","body":""},{"title":"Structure","caption":"Direct or partnered","body":""},{"title":"Deploy","caption":"Responsible capital","body":""}]'::jsonb,
  '[{"title":"Disciplined research","caption":"","body":"Decisions rest on evidence, not assumptions."},{"title":"Comprehensive due diligence","caption":"","body":"Legal, technical, environmental and commercial risks are examined before we commit."},{"title":"Lifecycle insight","caption":"","body":"Our development and management experience informs how we assess each opportunity."},{"title":"Aligned partnerships","caption":"","body":"Clear structures and governance keep every party working toward the same goal."}]'::jsonb,
  FALSE,
  20,
  TRUE,
  'Real Estate Investment & Partnerships | CoBuilt',
  'Disciplined research, due diligence and responsible capital deployment through direct investment and strategic partnerships.',
  '{"headline":"Strategic Opportunities. Responsible Investment. Sustainable Growth.","cardAction":"Explore Real Estate Investment","relatedSummary":"Responsible investment and collaboration built on disciplined analysis.","heroActions":[{"label":"Partner With Us","href":"/contact?type=partnership#enquiry"},{"label":"Contact Our Team","href":"/contact#enquiry"}],"overviewTitle":"Investment With Discipline and Purpose","scopeTitle":"What We Do","processTitle":"From Opportunity to Investment","processIntro":"","processCaption":"Disciplined analysis at every stage","benefitsTitle":"Why Partner With CoBuilt?","passportNote":"","projectsTitle":"","projectsBody":"","ctaTitle":"Let’s Explore the Opportunity Together.","ctaBody":"If you are considering a real estate investment or a strategic partnership, we would welcome a conversation about your objectives and how we might work together.","ctaActions":[{"label":"Partner With Us","href":"/contact?type=partnership#enquiry"},{"label":"Contact Our Team","href":"/contact#enquiry"}]}'::jsonb
),
(
  'land-development',
  'Land Acquisition, Land Banking & Land Development',
  'Strategic land, master-planned and made development-ready.',
  'We identify, acquire and develop strategically positioned land that can support residential, commercial and integrated community developments.',
  ARRAY[
    'Every great development begins with the right land. Through responsible acquisition, comprehensive due diligence, master planning and infrastructure development, we transform land into functional, development-ready and valuable real estate assets.'
  ],
  ARRAY[
    'Land acquisition: We identify and acquire strategically positioned land after careful assessment of location, ownership and development potential.',
    'Land banking: We hold well-located land for future development, with its long-term potential in view.',
    'Land development: We prepare land through master planning and infrastructure development, ready for residential, commercial and integrated community projects.'
  ],
  '{}'::text[],
  '{}'::text[],
  '[{"title":"Identify","caption":"Strategic land","body":""},{"title":"Diligence","caption":"Title, risk","body":""},{"title":"Acquire","caption":"Responsibly","body":""},{"title":"Plan","caption":"Master plan","body":""},{"title":"Prepare","caption":"Infrastructure","body":""}]'::jsonb,
  '[{"title":"Strategic selection","caption":"","body":"We look for land with real potential, not just availability."},{"title":"Thorough due diligence","caption":"","body":"Ownership, constraints and material risks are understood before we commit."},{"title":"Master planning","caption":"","body":"Land is planned as a whole, with infrastructure and future use in mind."},{"title":"Development expertise","caption":"","body":"Our experience across the real estate lifecycle shapes every land decision."}]'::jsonb,
  FALSE,
  30,
  TRUE,
  'Land Acquisition & Development | CoBuilt',
  'Strategic land acquisition, land banking and land development, from due diligence and master planning to infrastructure.',
  '{"headline":"Unlocking the Potential of Land.","cardAction":"Explore Land Development","relatedSummary":"Unlocking the potential of strategically located land.","heroActions":[{"label":"Partner With Us","href":"/contact?type=partnership#enquiry"},{"label":"Speak to Our Team","href":"/contact#enquiry"}],"overviewTitle":"From Raw Land to Development-Ready Asset","scopeTitle":"What We Do","processTitle":"From Land to Opportunity","processIntro":"","processCaption":"Development-ready land","benefitsTitle":"Why Work With CoBuilt?","passportNote":"","projectsTitle":"","projectsBody":"","ctaTitle":"Let’s Unlock the Potential of Your Land.","ctaBody":"If you own land, are looking to acquire it, or want to explore a development partnership, we would welcome a conversation about what it could become.","ctaActions":[{"label":"Partner With Us","href":"/contact?type=partnership#enquiry"},{"label":"Contact Our Team","href":"/contact#enquiry"}]}'::jsonb
),
(
  'property-asset-management',
  'Facilities, Property & Asset Management',
  'Preventive maintenance, transparent costs and long-term value protection.',
  'We manage properties so they keep performing, keep their value and keep their occupants satisfied long after construction ends.',
  ARRAY[
    'We believe a property’s success should be measured not only by its quality at completion but also by how well it performs throughout its operational life. Our management approach protects that performance, and the value that comes with it.'
  ],
  ARRAY[
    'Preventive maintenance: Planned upkeep that addresses issues early and extends the life of buildings and systems.',
    'Transparent operating costs: Clear, documented reporting so owners understand what a property costs to run.',
    'Responsible energy management: Practical measures to monitor and reduce energy consumption.',
    'Occupant satisfaction: Responsive service that keeps residents and tenants comfortable and confident.',
    'Long-term asset preservation: Decisions that protect condition, performance and value over time.'
  ],
  '{}'::text[],
  '{}'::text[],
  '[{"title":"Maintain","caption":"Preventive care","body":""},{"title":"Optimise","caption":"Energy use","body":""},{"title":"Report","caption":"Clear costs","body":""},{"title":"Preserve","caption":"Long-term value","body":""}]'::jsonb,
  '[{"title":"Built-in knowledge","caption":"","body":"We understand how properties are designed and constructed, which helps us manage them well."},{"title":"Cost clarity","caption":"","body":"Operating costs are reported openly, with no surprises."},{"title":"Efficiency focus","caption":"","body":"Energy and resource use are managed responsibly."},{"title":"Long-term view","caption":"","body":"We manage for how a property performs in years to come, not only today."}]'::jsonb,
  FALSE,
  40,
  TRUE,
  'Facilities & Asset Management | CoBuilt',
  'Preventive maintenance, transparent operating costs and responsible energy management to protect property value over time.',
  '{"headline":"Protecting Value Beyond Completion.","cardAction":"Explore Property & Asset Management","relatedSummary":"Protecting the performance and value of completed properties.","heroActions":[{"label":"Contact Our Team","href":"/contact#enquiry"},{"label":"Partner With Us","href":"/contact?type=partnership#enquiry"}],"overviewTitle":"Performance Over the Life of a Property","scopeTitle":"Our Approach","processTitle":"Managing Value Over Time","processIntro":"","processCaption":"Occupant satisfaction at the centre of every decision","benefitsTitle":"Why Choose CoBuilt?","passportNote":"","projectsTitle":"","projectsBody":"","ctaTitle":"Let’s Improve the Performance of Your Property.","ctaBody":"Whether you own, invest in or occupy a property, we would welcome a conversation about protecting its performance and value.","ctaActions":[{"label":"Contact Our Team","href":"/contact#enquiry"},{"label":"Partner With Us","href":"/contact?type=partnership#enquiry"}]}'::jsonb
)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  standfirst = EXCLUDED.standfirst,
  body = EXCLUDED.body,
  covers = EXCLUDED.covers,
  deliverables = EXCLUDED.deliverables,
  suited_to = EXCLUDED.suited_to,
  process = EXCLUDED.process,
  benefits = EXCLUDED.benefits,
  informational = EXCLUDED.informational,
  sort_order = EXCLUDED.sort_order,
  published = EXCLUDED.published,
  meta_title = EXCLUDED.meta_title,
  meta_description = EXCLUDED.meta_description,
  page = EXCLUDED.page;

UPDATE services SET published = FALSE
 WHERE slug NOT IN ('real-estate-development', 'real-estate-investment', 'land-development', 'property-asset-management');
