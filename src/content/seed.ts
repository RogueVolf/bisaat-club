import type { SiteContent } from "./schema";

export const SEED: SiteContent = {
  settings: {
    openingAt: "2026-12-12T09:00:00+05:30",
    timezone: "Asia/Kolkata",
    hours: {
      opens: "09:00",
      closes: "23:00",
      days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
    },
    hoursText: "9 AM to 11 PM",
    openLabel: "Open today",
    address: {
      line1: "5th Floor, Gold Mani Business Centre",
      street: "Coles Road",
      locality: "Frazer Town",
      city: "Bengaluru",
      region: "Karnataka",
      postalCode: "560005",
      landmark: "Near Kunafa World, at the junction of Coles Road and Cleveland Road",
      country: "IN",
    },
    shortAddress: "5th Floor, Gold Mani Business Centre",
    whatsapp: "+919945205694",
    instagram: "bisaatclub",
    bookingUrl: "https://wa.me/919945205694",
    bookingLabel: "Book on WhatsApp",
    mapsUrl:
      "https://www.google.com/maps/search/?api=1&query=Gold+Mani+Business+Centre+Coles+Road+Frazer+Town+Bangalore",
    paymentMethods: ["Cash", "UPI"],
    houseRules: ["No laptops", "No smoking", "No alcohol", "No outside food", "Keep the space pleasant for everyone"],
  },
  zones: [
    {
      id: "door", order: 0, spotLabel: null,
      kicker: "A third space in Frazer Town", title: "Play. Read. Stay.",
      body: "PS5, sim racing, board games and a free library on one floor. Open 9 AM to 11 PM. One rule: no laptops.",
      price: "",
      cam: [3.45, 4.95], yaw: 30, pitch: -5, at: null,
    },
    {
      id: "ps5", order: 1, spotLabel: "PS5 corner",
      kicker: "Along the left wall", title: "PS5 corner",
      body: "Bean bags at one screen, a sofa at the other. Up to four players each. EA FC 27, GTA 6, Tekken 8 and more.",
      price: "₹300 an hour on weekdays, ₹500 on weekends",
      cam: [4.1, 2.55], yaw: -90, pitch: -12, at: [1.5, 1.0, 2.5],
      pageSlug: "whats-here",
    },
    {
      id: "race", order: 2, spotLabel: "Sim rigs",
      kicker: "Against the far wall", title: "Sim racing",
      body: "Two F1-style cockpits, one PS5, one Xbox. Gran Turismo 7 and F1 25.",
      price: "₹400 to ₹650 an hour",
      cam: [4.35, 4.5], yaw: 0, pitch: -8, at: [4.3, 1.3, 1.2],
      pageSlug: "sim-racing",
    },
    {
      id: "games", order: 3, spotLabel: "Board games",
      kicker: "In the middle of the room", title: "Board games and chai",
      body: "The chill zone. Pick a table, open a box, lose track of the afternoon.",
      price: "₹500 for 30 days. Free if you book gaming.",
      cam: [4.5, 4.3], yaw: 62, pitch: -12, at: [6.9, 1.0, 2.9],
      pageSlug: "third-space",
    },
    {
      id: "lib", order: 4, spotLabel: "Reading room",
      kicker: "By the long windows", title: "Reading room",
      body: "A bookshelf at each end and reading lamps on the tables. 500+ books, run by Safar-e-Siyahi. Borrow one or read it here.",
      price: "Always free",
      cam: [7.7, 3.7], yaw: 52, pitch: -7, at: [9.8, 1.2, 2.7],
      pageSlug: "library",
    },
    {
      id: "desk", order: 5, spotLabel: "Reception",
      kicker: "Reception, by the door", title: "Start here.",
      body: "Walk up, pick a zone, stay as long as you like. Or book ahead on WhatsApp.",
      price: "",
      cam: [5.9, 2.1], yaw: 179, pitch: 0, at: [5.95, 1.3, 4.7],
      pageSlug: "visit",
    },
  ],
  prices: [
    { id: "ps5-couch", item: "PS5 couch station, up to 4 players", weekdayRate: 300, weekendRate: 500, unit: "hour", note: "", order: 0 },
    { id: "ps5-sim", item: "PS5 sim rig", weekdayRate: 500, weekendRate: 650, unit: "hour", note: "", order: 1 },
    { id: "xbox-sim", item: "Xbox sim rig", weekdayRate: 400, weekendRate: 550, unit: "hour", note: "", order: 2 },
    { id: "chill-pass", item: "Chill-zone pass", weekdayRate: 500, weekendRate: 500, unit: "30 days", note: "Free for anyone who books gaming", order: 3 },
    { id: "student-hour", item: "Student Hour", weekdayRate: null, weekendRate: null, unit: "session", note: "30% off, weekdays 11 AM to 4 PM", order: 4 },
    { id: "library", item: "Library", weekdayRate: null, weekendRate: null, unit: "free", note: "Always free; 500+ books, run by Safar-e-Siyahi (safaresiyahi.in)", order: 5 },
  ],
  events: [],
  pages: [
    {
      slug: "whats-here",
      title: "What's here: PS5, sim racing, board games and a library",
      description: "Things to do in Frazer Town, Bangalore: a PS5 corner, sim racing rigs, board games and a free library on one floor. No laptops, just play.",
      heading: "What's here",
      intro: "Bisaat Club is one floor in Frazer Town, Bangalore, set out in five corners. Walk in, pick the one that suits your mood, and stay as long as you like.",
      sections: [
        {
          heading: "PS5 corner",
          body: "Bean bags at one screen, a sofa at the other, and room for up to four players on each. EA FC 27, GTA 6, Tekken 8 and more.",
        },
        {
          heading: "Sim racing",
          body: "Two F1-style cockpits, one on PS5 and one on Xbox, with Gran Turismo 7 and F1 25. Read more on the sim racing page.",
        },
        {
          heading: "Board games and chai",
          body: "The chill zone is the middle of the room. Pick a table, open a box and lose track of the afternoon. It is the heart of our third space.",
        },
        {
          heading: "Reading room",
          body: "Long windows, reading lamps and a bookshelf at each end. More than 500 books, free to borrow or read here.",
        },
        {
          heading: "Reception",
          body: "Walk up, pick a zone and settle in, or book ahead on WhatsApp. The price list has what each corner costs.",
        },
      ],
    },
    {
      slug: "sim-racing",
      title: "Sim racing in Bangalore: F1 simulator rigs in Frazer Town",
      description: "Two F1-style racing simulator cockpits in Frazer Town, Bangalore: one PS5, one Xbox. Gran Turismo 7 and F1 25. Book a rig by the hour.",
      heading: "Sim racing in Bangalore",
      intro: "Two F1-style cockpits on the far wall of the club, one running on PS5 and one on Xbox. Come for a quick lap or a long session with friends.",
      sections: [
        {
          heading: "The rigs",
          body: "Both cockpits are F1-style, so you sit low and race properly. Take the PS5 rig or the Xbox rig, whichever suits the game you want.",
        },
        {
          heading: "The games",
          body: "Gran Turismo 7 and F1 25 are ready to go. Whether you want clean laps in a road car or wheel-to-wheel racing in a Formula 1 car, there is a seat for it.",
        },
        {
          heading: "Prices and booking",
          body: "Rigs are charged by the hour, with weekday and weekend rates. The price list shows both rates for the PS5 and Xbox rigs. Weekends fill up first, so book ahead on WhatsApp if you have a time in mind.",
        },
      ],
    },
    {
      slug: "third-space",
      title: "A third space in Bangalore: play, read and stay, no laptops",
      description: "Bisaat Club is a third space in Frazer Town, Bangalore. Board games, PS5, a free library and one rule: no laptops. Stay as long as you like.",
      heading: "A third space in Frazer Town",
      intro: "A third space is somewhere that is neither home nor work, where you can simply be around other people. Bisaat Club is ours: a place to hang out in Bangalore without a laptop in sight.",
      sections: [
        {
          heading: "Stay for hours",
          body: "Nobody hurries you here. Pick a table, a sofa or a bean bag and settle in for the afternoon with friends, or on your own.",
        },
        {
          heading: "One rule: no laptops",
          body: "Work stays at the door, which keeps the room for conversation, games and books. The house rules on the visit page cover the rest.",
        },
        {
          heading: "Board games and the chill-zone pass",
          body: "The chill zone is where the board games live. A chill-zone pass covers 30 days, and it is free for anyone who books gaming. See the price list for the details.",
        },
        {
          heading: "A library on the floor",
          body: "Our reading room is a free library of 500+ books. Borrow one, or read it right here.",
        },
      ],
    },
    {
      slug: "prices",
      title: "Prices: PS5, sim racing and board games in Bangalore",
      description: "Bisaat Club price list: PS5 per hour, sim racing rigs, the chill-zone pass, Student Hour and a free library. Weekday and weekend rates, Frazer Town.",
      heading: "Prices",
      intro: "Simple hourly rates for gaming, with one rate for weekdays and another for weekends. The full list is below, straight from the club.",
      sections: [
        {
          heading: "How it works",
          body: "Gaming is charged by the hour. Weekend rates are a little higher than weekday rates, and the list below shows both side by side.",
        },
        {
          heading: "Student Hour and the chill-zone pass",
          body: "Students get a discount during Student Hour, and the chill-zone pass is free for anyone who books gaming. The notes beside each item in the list have the details.",
        },
        {
          heading: "The library is free",
          body: "Reading is always free, and nobody has to buy anything to stay. Payment details are on the visit page.",
        },
      ],
    },
    {
      slug: "library",
      title: "Free library in Frazer Town, Bangalore: 500+ books",
      description: "A free lending library and reading room in Frazer Town, Bangalore. 500+ books run by Safar-e-Siyahi. Borrow one or read it here, no laptops.",
      heading: "The reading room",
      intro: "A free library on the 5th floor, with more than 500 books on the shelves. Borrow one, or find a lamp and read it here.",
      sections: [
        {
          heading: "Run by Safar-e-Siyahi",
          body: "The library is run by Safar-e-Siyahi. You can find out more at safaresiyahi.in.",
        },
        {
          heading: "Borrow or stay",
          body: "There is a bookshelf at each end of the room and reading lamps on the tables, set by the long windows. Take a book home, or read it here for as long as you like. It is always free.",
        },
      ],
    },
    {
      slug: "events",
      title: "Events at Bisaat Club: board game nights in Bangalore",
      description: "Upcoming events at Bisaat Club in Frazer Town, Bangalore: board game nights and more. Follow us on Instagram for what is next.",
      heading: "Events",
      intro: "Upcoming events at the club are listed below, and past ones drop off by themselves.",
      sections: [
        {
          heading: "Staying in the loop",
          body: "When there is nothing listed, check our Instagram for what is coming. Plans change, and that is where we post first.",
        },
      ],
    },
    {
      slug: "visit",
      title: "Visit Bisaat Club: address, hours and how to get here",
      description: "How to reach Bisaat Club in Frazer Town, Bangalore: address, landmark, hours, parking, payment and house rules. Walk-ins welcome.",
      heading: "Visit Bisaat Club",
      intro: "We are on the 5th floor of Gold Mani Business Centre in Frazer Town, Bangalore. Walk-ins are welcome, and the details below should get you through the door.",
      sections: [
        {
          heading: "Getting here",
          body: "Look for the landmark listed with the address below. There is street parking only, and none in the building.",
        },
        {
          heading: "Getting up",
          body: "The lift goes to the 4th floor, and then there is one flight of stairs up to the 5th. The club is not step-free, so please plan for the stairs.",
        },
        {
          heading: "Paying and house rules",
          body: "We take the payment methods listed below, and no cards. The house rules are listed too, and they are there to keep the space pleasant for everyone.",
        },
      ],
      faq: [
        {
          question: "Do I need to book?",
          answer: "No, walk-ins are welcome. Booking ahead is appreciated for a smooth visit, especially at weekends. You can book on WhatsApp.",
        },
        {
          question: "How early should I arrive for a booking?",
          answer: "Please arrive at least 15 minutes before your slot.",
        },
        {
          question: "Can under-18s visit?",
          answer: "Yes, with an adult guardian present.",
        },
        {
          question: "Can I bring my own food?",
          answer: "No outside food, please. We sell packaged food and drinks at the club.",
        },
        {
          question: "Where do I park?",
          answer: "There is street parking only. The building has no parking.",
        },
        {
          question: "How do I get up to the club?",
          answer: "Take the lift to the 4th floor, then climb one flight of stairs to the 5th. The club is not step-free.",
        },
      ],
    },
  ],
};
