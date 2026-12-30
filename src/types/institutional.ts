/** Content types that carry the institutional layer of the site. */

export interface Testimonial {
  id: string;
  quote: string;
  author: string;
  business: string;
  city: string;
}

export interface Branch {
  city: string;
  state: string;
  street: string;
  neighborhood: string;
  postalCode: string;
  /** The whole address on one line, written the same everywhere. */
  address: string;
  /** `schema` is the same schedule for search engines. */
  hours: {
    days: string;
    time: string;
    schema: { dayOfWeek: string[]; opens: string; closes: string };
  }[];
}

export interface Faq {
  id: string;
  question: string;
  answer: string;
}
