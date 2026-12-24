/**
 * Rayon-style canvas layers for Facade Studio Pro.
 *
 * Every placed element belongs to exactly one layer, derived from its
 * element category:
 *  - OPENINGS: windows & doors (the cut-through elements)
 *  - ELEMENTS: everything else (gates, balconies, railings, cladding,
 *    roof, structural projections, extras)
 *  - WALL: the building shell itself (plinth, floor bands, slabs, parapet)
 *  - TEXT: dimension lines & labels drawn on the canvas
 *
 * WALL and TEXT have no placed elements; hiding them hides the building
 * shell / dimension chains respectively.
 */
import {
  ELEMENT_CATEGORY_BY_KIND,
  ElementKind,
} from './elements';

export type LayerId = 'wall' | 'openings' | 'elements' | 'text';

export interface LayerDefinition {
  id: LayerId;
  label: string;
  description: string;
}

export const LAYERS: readonly LayerDefinition[] = [
  { id: 'wall', label: 'WALL', description: 'Building shell — plinth, floors, slabs, parapet' },
  { id: 'openings', label: 'OPENINGS', description: 'Windows, doors, vents & shutters' },
  { id: 'elements', label: 'ELEMENTS', description: 'Gates, balconies, railings, cladding, roof & extras' },
  { id: 'text', label: 'TEXT', description: 'Dimension lines & labels' },
] as const;

export function getElementLayer(kind: ElementKind): LayerId {
  const category = ELEMENT_CATEGORY_BY_KIND[kind];
  if (category === 'windows' || category === 'doors') return 'openings';
  return 'elements';
}

export function isLayerHidden(hiddenLayers: readonly LayerId[] | undefined, id: LayerId): boolean {
  return hiddenLayers?.includes(id) ?? false;
}

export function isLayerLocked(lockedLayers: readonly LayerId[] | undefined, id: LayerId): boolean {
  return lockedLayers?.includes(id) ?? false;
}
