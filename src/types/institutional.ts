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
  address: string;
  hours: { days: string; time: string }[];
}

export interface Faq {
  id: string;
  question: string;
  answer: string;
}
