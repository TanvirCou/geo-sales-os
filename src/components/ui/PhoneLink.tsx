/** The dialable numbers inside a saved phone field, which may hold more than one. */
export function splitPhones(value: string) {
  const bangla = "০১২৩৪৫৬৭৮৯";
  const parts = value
    .split(/\s*[,;/|\n]\s*/)
    .filter(Boolean)
    .map((label) => {
      let dial = label.replace(/[০-৯]/g, (d) => String(bangla.indexOf(d))).replace(/[^\d+]/g, "");
      // Spreadsheets drop the leading 0 of a Bangladeshi mobile number
      if (/^1[3-9]\d{8}$/.test(dial)) dial = `0${dial}`;
      return { label, dial: /^\+?\d{5,15}$/.test(dial) ? dial : null };
    });
  // Text such as "N/A" holds no number, so show it as it was saved
  return parts.some((part) => part.dial) ? parts : [{ label: value, dial: null }];
}

/** A phone number that opens the phone's call screen when tapped. */
export function PhoneLink({ phone }: { phone: string }) {
  return (
    <>
      {splitPhones(phone).map(({ label, dial }, index) => (
        <span key={index}>
          {index > 0 && ", "}
          {dial ? (
            <a
              href={`tel:${dial}`}
              onClick={(e) => e.stopPropagation()}
              title={`Call ${label}`}
              className="inline-block py-1 -my-1 text-blue-600 dark:text-blue-400 underline underline-offset-2"
            >
              {label}
            </a>
          ) : (
            label
          )}
        </span>
      ))}
    </>
  );
}
