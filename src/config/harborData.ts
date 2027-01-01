// The Harbor's own numbers and names.
import type { NightLocation } from './truckData';

/** Days on the Activities sheet's calendar, today included. */
export const HARBOR_WEEK = 7;

/** The places to cook, short enough for the dock. */
export const SPOT_NAMES: Readonly<Record<NightLocation, string>> = { grill: 'Beach Grill', truck: 'Food Truck', sushi: 'Pier Sunset' };
