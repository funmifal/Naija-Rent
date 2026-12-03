/**
 * Common formatting helpers for House Rental mobile application
 */

export function capitalize(str: string): string {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

export function formatDate(dateString: string): string {
  try {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateString;
  }
}

export function formatPropertyType(type: string): string {
  const map: Record<string, string> = {
    APARTMENT: 'Apartment',
    HOUSE: 'House',
    DUPLEX: 'Duplex',
    SELF_CONTAINED: 'Self-Contained',
    STUDIO: 'Studio',
    ROOM: 'Room',
  };
  return map[type.toUpperCase()] || type;
}
