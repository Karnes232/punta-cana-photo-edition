import React, { useEffect, useState } from 'react';
import { attributionKeys, captureLeadAttribution } from '../../utils/leadAttribution';

// Render during Gatsby SSR so Netlify recognizes every submitted metadata field.
export default function LeadAttributionFields() {
  const [fields, setFields] = useState({});
  useEffect(() => { setFields(captureLeadAttribution()); }, []);
  return attributionKeys.map(name => <input key={name} type="hidden" name={name} value={fields[name] || ''} readOnly />);
}
