/**
 * @module lib/certificate-engraved-plates
 *
 * Client-only registry of our 7 Museum-Grade Banknote Intaglio Engraved
 * Certificate Border Plates (Vite-bundled high-resolution artwork + reference
 * Caduceus Sovereign Guilloché plate).
 *
 * Kept strictly client-side so server.ts / tsx never imports .jpg assets.
 */
import royalNavyGoldPlate from '../assets/images/cert_border_royal_navy_gold_1798320550256.jpg';
import emeraldTreasuryPlate from '../assets/images/cert_border_emerald_treasury_1798320548907.jpg';
import crimsonDiplomaPlate from '../assets/images/cert_border_crimson_diploma_1798320551551.jpg';
import sapphireBirthPlate from '../assets/images/cert_border_sapphire_birth_1798320552768.jpg';
import charcoalObsidianPlate from '../assets/images/cert_border_charcoal_obsidian_1798320553003.jpg';
import amberSovereignPlate from '../assets/images/cert_border_amber_sovereign_1798320554712.jpg';
import type {CertificateBorderId} from '../shared/certificate-borders.ts';

export interface EngravedPlateAsset {
  id: CertificateBorderId;
  imageUrl: string;
  /** Safe inner margin in mm for A4 portrait so clinical copy stays strictly inside the white frame center. */
  safeMarginMmA4: number;
  /** Safe inner margin in mm for A5 portrait. */
  safeMarginMmA5: number;
  paletteLabel: string;
}

export const ENGRAVED_PLATE_ASSETS: Partial<Record<CertificateBorderId, EngravedPlateAsset>> = {
  'intaglio-caduceus-sovereign': {
    id: 'intaglio-caduceus-sovereign',
    imageUrl: '/assets/aistudio/image_cfa32f8f_8606d77c.jpeg',
    safeMarginMmA4: 26,
    safeMarginMmA5: 19,
    paletteLabel: 'Slate Blue · Sage Teal · Antique Gold',
  },
  'intaglio-royal-navy-gold': {
    id: 'intaglio-royal-navy-gold',
    imageUrl: royalNavyGoldPlate,
    safeMarginMmA4: 28,
    safeMarginMmA5: 20,
    paletteLabel: 'Imperial Navy · Burnished Gold',
  },
  'intaglio-emerald-treasury': {
    id: 'intaglio-emerald-treasury',
    imageUrl: emeraldTreasuryPlate,
    safeMarginMmA4: 28,
    safeMarginMmA5: 20,
    paletteLabel: 'Sovereign Emerald · Champagne Gold',
  },
  'intaglio-crimson-diploma': {
    id: 'intaglio-crimson-diploma',
    imageUrl: crimsonDiplomaPlate,
    safeMarginMmA4: 30,
    safeMarginMmA5: 22,
    paletteLabel: 'Academic Crimson · Metallic Gold',
  },
  'intaglio-sapphire-birth': {
    id: 'intaglio-sapphire-birth',
    imageUrl: sapphireBirthPlate,
    safeMarginMmA4: 27,
    safeMarginMmA5: 19.5,
    paletteLabel: 'Civil Sapphire · Silver-Teal · Pearl Gold',
  },
  'intaglio-obsidian-meander': {
    id: 'intaglio-obsidian-meander',
    imageUrl: charcoalObsidianPlate,
    safeMarginMmA4: 29,
    safeMarginMmA5: 21,
    paletteLabel: 'Obsidian Charcoal · Pewter · Silver-Gold',
  },
  'intaglio-amber-sovereign': {
    id: 'intaglio-amber-sovereign',
    imageUrl: amberSovereignPlate,
    safeMarginMmA4: 30,
    safeMarginMmA5: 22,
    paletteLabel: 'Forest Teal · Antique Bronze · Navy',
  },
};

export function getEngravedPlateAsset(borderId: CertificateBorderId): EngravedPlateAsset | null {
  return ENGRAVED_PLATE_ASSETS[borderId] ?? null;
}
