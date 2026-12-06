// The one project number every page shows, so the hero, /about and /work can never disagree.
// Kept apart from content/services.ts, which client components import: this file pulls in all project data.
import { fresh } from "./services";
import { plates, prints } from "./work";

export const projectParts = { caseStudies: plates.length, shipped: prints.length, fresh: Object.keys(fresh).length };
export const projectCount = projectParts.caseStudies + projectParts.shipped + projectParts.fresh;
