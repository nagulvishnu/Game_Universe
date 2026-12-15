import type { CharacterStyle } from '../scene/characterStyle';
import type { RideCategory } from './types';

export interface RiderLook extends CharacterStyle { shirt: string; helmet: string }
export interface PlayOptions {
  touch: 'auto' | 'on' | 'off'; reducedMotion: boolean; highContrast: boolean; textScale: number;
  captions: boolean; voice: boolean; ambience: number; bindings: Record<string, string>;
}
export interface Experience {
  look: RiderLook; options: PlayOptions; chapters: string[]; jobs: Record<string, number>;
  trust: Record<string, number>; conversations: Record<string, number>; visits: string[];
  badges: string[]; tutorial: string[]; rewardedRides: string[]; endingSeen: boolean;
}
export const DEFAULT_LOOK: RiderLook = { shirt: '#2563eb', helmet: '#243544', skin: '#925d3e', hair: '#211d1b', trousers: '#273548', accent: '#d8af66', hairstyle: 'crop', clothing: 'office', moustache: false, glasses: false, height: 1, build: 1 };
export const DEFAULT_OPTIONS: PlayOptions = { touch: 'auto', reducedMotion: false, highContrast: false, textScale: 1, captions: true, voice: false, ambience: 0.45, bindings: {} };
export function freshExperience(): Experience {
  return { look: { ...DEFAULT_LOOK }, options: { ...DEFAULT_OPTIONS, bindings: {} }, chapters: [], jobs: {}, trust: {}, conversations: {}, visits: [], badges: [], tutorial: [], rewardedRides: [], endingSeen: false };
}
export const PEOPLE = [
  { id: 'meena', name: 'Meena', role: 'Flower seller & neighborhood mentor', poi: 'temple-mylapore', shirt: '#c16c83', variant: 4, greeting: 'Vanakkam! A good rider remembers the people, not just the fare.', tamil: 'வணக்கம்! நலமா?', response: 'The morning garlands go to Mylapore. Find time to help your neighbors between fares.', choice: 'I will make time for our neighborhood.', other: 'I need to learn the route first.' },
  { id: 'arun', name: 'Arun', role: 'Mechanic & old friend', poi: 'garage1', shirt: '#55877b', variant: 5, greeting: 'Your brakes and your promises should both hold when the road gets difficult.', tamil: 'பாதுகாப்பாக ஓட்டுங்கள்.', response: 'Keep fuel above a quarter tank and service the brakes. No deadline is worth an accident.', choice: 'Safety comes before surge fares.', other: 'Show me where I can service the bike.' },
  { id: 'kavya', name: 'Kavya', role: 'Student & community organizer', poi: 'park-semozhi', shirt: '#a487b7', variant: 7, greeting: 'Chennai is more than traffic. We are mapping shade, gardens and accessible meeting places.', tamil: 'மீண்டும் சந்திப்போம்.', response: 'The park volunteers need reliable rides. Meet us at Semmozhi Poonga after class.', choice: 'Everyone deserves a reliable ride.', other: 'I would like to explore the park.' },
  { id: 'ibrahim', name: 'Ibrahim', role: 'Harbor shift coordinator', poi: 'harbor', shirt: '#d49a4a', variant: 17, greeting: 'Every container has a timetable. Every worker has a family waiting at home.', tamil: 'நன்றி நண்பா.', response: 'Our shift passengers need safe transport from the harbor gate, not a race through the container yard.', choice: 'Your crew can count on me.', other: 'Tell me about the harbor route.' },
] as const;
export interface JourneyJob { id: string; title: string; pickup: string; dest: string; category: RideCategory; npc: string; bonus: number; intro: string; finish: string }
export const CHAPTERS: JourneyJob[] = [
  { id: 'first-light', title: '1 · First Light, Filter Coffee', pickup: 'rest1', dest: 'temple-mylapore', category: 'commuter', npc: 'meena', bonus: 350, intro: 'Meena has an early flower delivery. Start with one dependable ride.', finish: 'Meena: You kept your word. The neighborhood will remember.' },
  { id: 'green-city', title: '2 · A Little More Shade', pickup: 'temple-mylapore', dest: 'park-semozhi', category: 'student', npc: 'kavya', bonus: 450, intro: 'Meet Kavya and take her to the botanical garden volunteer meeting.', finish: 'Kavya: You are helping us connect the city, one person at a time.' },
  { id: 'central-promise', title: '3 · The Central Connection', pickup: 'park-semozhi', dest: 'railway', category: 'railway', npc: 'arun', bonus: 600, intro: 'Arun needs to collect a visitor at Central. Keep the ride smooth.', finish: 'Arun: That is how you build a reputation, not just an odometer.' },
  { id: 'harbor-shift', title: '4 · Beyond the Harbor Gate', pickup: 'railway', dest: 'harbor', category: 'commuter', npc: 'ibrahim', bonus: 750, intro: 'Take Ibrahim to his shift. His crew could become your first regular customers.', finish: 'Ibrahim: There will always be work for someone this reliable.' },
  { id: 'departures', title: '5 · Departures, Not Goodbyes', pickup: 'harbor', dest: 'airport', category: 'airport', npc: 'ibrahim', bonus: 900, intro: 'A family reunion begins at the airport. Bring Ibrahim to the terminal.', finish: 'Ibrahim: You brought us together. That matters more than the tip.' },
  { id: 'city-lights', title: '6 · Royapettah After Class', pickup: 'airport', dest: 'mall', category: 'shopping', npc: 'kavya', bonus: 1100, intro: 'Kavya is back from a student conference, with a community exhibition to prepare.', finish: 'Kavya: Our exhibition has a new story: the rider who always shows up.' },
  { id: 'coastal-promise', title: '7 · A Promise by the Sea', pickup: 'mall', dest: 'beach', category: 'tourist', npc: 'meena', bonus: 1400, intro: 'Meena wants a quiet moment by the sea. Follow the coastal road to the promenade.', finish: 'Meena: Take a breath. You have come a long way since the first cup of coffee.' },
  { id: 'homecoming', title: '8 · A City That Knows Your Name', pickup: 'beach', dest: 'temple-marundeeswarar', category: 'tourist', npc: 'arun', bonus: 2000, intro: 'Arun is taking you to a neighborhood celebration. Bring the journey home.', finish: 'Arun: Whatever name goes on your company, keep being this person. Story complete — your business and free-roam life continue.' },
];
export const CONTRACTS: JourneyJob[] = [
  { id: 'airport-link', title: 'Airport family transfer', pickup: 'hotel1', dest: 'airport', category: 'airport', npc: 'ibrahim', bonus: 300, intro: 'A scheduled terminal transfer.', finish: 'Family safely at the terminal.' },
  { id: 'garden-volunteers', title: 'Garden volunteer shuttle', pickup: 'park-nageswara', dest: 'park-semozhi', category: 'student', npc: 'kavya', bonus: 220, intro: 'Connect two community gardens.', finish: 'The volunteers are ready for the day.' },
  { id: 'temple-flowers', title: 'Flower market connection', pickup: 'market', dest: 'temple-mylapore', category: 'shopping', npc: 'meena', bonus: 250, intro: 'A flower seller needs a ride to the courtyard.', finish: 'Flowers arrived in time.' },
  { id: 'harbor-home', title: 'Harbor worker homebound', pickup: 'harbor', dest: 'apt1', category: 'commuter', npc: 'ibrahim', bonus: 320, intro: 'A safe trip home after a long shift.', finish: 'Another worker is home safely.' },
  { id: 'beach-walk', title: 'Marina evening visitor', pickup: 'railway', dest: 'beach', category: 'tourist', npc: 'arun', bonus: 250, intro: 'A visitor wants to see the Bay of Bengal.', finish: 'The visitor found the coast.' },
  { id: 'mall-worker', title: 'Royapettah retail shift', pickup: 'bus', dest: 'mall', category: 'commuter', npc: 'kavya', bonus: 240, intro: 'Help a retail worker reach their shift.', finish: 'A dependable commute makes a difference.' },
  { id: 'fishing-village', title: 'Fishing community connection', pickup: 'beach', dest: 'rest5', category: 'commuter', npc: 'ibrahim', bonus: 230, intro: 'Take a local vendor from the fishing shore to the restaurant.', finish: 'The shore and city stay connected.' },
  { id: 'adyar-weekend', title: 'Adyar family outing', pickup: 'park-adyar', dest: 'beach', category: 'tourist', npc: 'meena', bonus: 260, intro: 'An easy coastal outing, without rushing.', finish: 'A peaceful day out, made possible by you.' },
];
export const TUTORIAL = [
  { id: 'map', title: 'Find your city', text: 'Open the map (M or the Map button). Landmark cards start GPS navigation.' },
  { id: 'look', title: 'Make this rider yours', text: 'Open Journey → Wardrobe. Choose your face details, clothes and helmet, then save your look.' },
  { id: 'mount', title: 'Meet your motorcycle', text: 'Walk to the red bike outside your lodge. Press Interact (E) to mount; brake before dismounting.' },
  { id: 'ride', title: 'Earn your first fare', text: 'Start Chapter 1 in Journey. Follow blue GPS to pickup, stop, wait for the passenger, then press Interact to board. Follow orange GPS and Interact to drop off.' },
  { id: 'visit', title: 'Meet your neighbors', text: 'Dismount near a named contact. Walk up and Interact to talk. Contacts are also listed in Journey → People.' },
];
