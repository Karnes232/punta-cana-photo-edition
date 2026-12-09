import React from 'react';
import { attributionKeys } from '../../utils/leadAttribution';

// Render during Gatsby SSR so Netlify recognizes every submitted metadata field.
export default function LeadAttributionFields() {
  return attributionKeys.map(name => <input key={name} type="hidden" name={name} defaultValue="" />);
}
