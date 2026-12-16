import { DEFAULT_BOOKING, type SiteContent } from "./schema";

export const SEED: SiteContent = {
  settings: {
    openingAt: "2026-12-12T11:00:00+05:30",
    timezone: "Asia/Kolkata",
    hours: {
      opens: "11:00",
      closes: "23:00",
      days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
    },
    hoursText: "11 AM to 11 PM",
    openLabel: "Now open",
    address: {
      line1: "5th Floor, Gold Mani Business Center",
      street: "39/1, Coles Road",
      locality: "Frazer Town",
      city: "Bangalore",
      region: "Karnataka",
      postalCode: "560005",
      // Shown as "Directions" on the site
      landmark: "Take the lift to the 4th floor, then one flight of stairs up.",
      country: "IN",
    },
    shortAddress: "5th Floor, Gold Mani Business Center",
    whatsapp: "+919945205694",
    instagram: "bisaatclub",
    bookingUrl: "/book",
    bookingLabel: "Book a slot",
    booking: DEFAULT_BOOKING,
    mapsUrl: "https://maps.app.goo.gl/CsqWQugs4k1pboaD9",
    paymentMethods: ["Cash", "UPI", "Cards"],
    houseRules: ["No laptops", "No smoking", "No alcohol", "No outside food", "Keep the space pleasant for everyone"],
    geo: { latitude: 12.9954352, longitude: 77.6142372 },
  },
  zones: [
    {
      id: "door", order: 0, spotLabel: null,
      kicker: "Stay as long as you like", title: "Play. Read. Stay.",
      body: "PS5, sim racing, board games and a free library on one floor. Open 11 AM to 11 PM, every day. One rule: no laptops.",
      price: "",
      cam: [5.43, 7.25], yaw: 30, pitch: -8, at: null,
    },
    {
      id: "ps5", order: 1, spotLabel: "PS5 corner",
      kicker: "Along the left wall", title: "PS5 corner",
      body: "Bean bags at one screen, a sofa at the other. Up to four players each. EA FC 27, GTA 6, Tekken 8 and more.",
      price: "₹300 an hour on weekdays, ₹500 on weekends",
      cam: [5.5, 3.5], yaw: -90, pitch: -11, at: [1.5, 1.0, 3.45],
      pageSlug: "ps5",
    },
    {
      id: "race", order: 2, spotLabel: "Sim rigs",
      kicker: "Against the far wall", title: "Sim racing",
      body: "Two F1-style cockpits, same price: PS5 with a Thrustmaster T248R, Xbox with a Logitech G920. Gran Turismo 7 and F1 25.",
      price: "₹500 an hour on weekdays, ₹650 on weekends",
      cam: [6.08, 5.3], yaw: 0, pitch: -8, at: [6.03, 1.3, 1.2],
      pageSlug: "sim-racing",
    },
    {
      id: "games", order: 3, spotLabel: "Board games",
      kicker: "In the middle of the room", title: "Board games",
      body: "The chill zone. Pick a table, open a box, lose track of the afternoon. Coffee and canned drinks at the counter.",
      price: "₹500 for 30 days of board games",
      cam: [6.55, 5.84], yaw: 62, pitch: -14, at: [9.66, 1.0, 4.06],
      pageSlug: "third-space",
    },
    {
      id: "baithak", order: 4, spotLabel: null,
      kicker: "Every Thursday, 7 PM to 10 PM", title: "Bisaat Baithak",
      body: "Our weekly game night. Come alone or bring friends. We'll find you a table and teach you the game. The first one is Thursday 17 December 2026.",
      price: "₹250 per person, with board games and a canned drink",
      cam: [6.55, 5.84], yaw: 62, pitch: -14, at: null,
      pageSlug: "baithak",
    },
    {
      id: "lib", order: 5, spotLabel: "Reading room",
      kicker: "By the long windows", title: "Reading room",
      body: "A bookshelf at each end and reading lamps on the tables. 500+ books, run by Safar-e-Siyahi. Borrow one or read it here.",
      price: "Always free",
      cam: [11.47, 5.27], yaw: 52, pitch: -11, at: [14.2, 1.2, 3.78],
      pageSlug: "library",
    },
    {
      id: "desk", order: 6, spotLabel: "Pantry",
      kicker: "At the counter, by the door", title: "The Pantry",
      body: "Coffee, tea and canned drinks, plus a few snacks that change through the week. See what's on today on the food and drinks page.",
      price: "",
      cam: [6.4, 4.6], yaw: 141, pitch: -10, at: [8.33, 1.3, 6.9],
      pageSlug: "food",
    },
  ],
  prices: [
    { id: "ps5-couch", item: "PS5 couch, up to 4 players", weekdayRate: 300, weekendRate: 500, unit: "hour", note: "One price for the whole couch", order: 0 },
    { id: "sim-rig", item: "Sim racing rig", weekdayRate: 500, weekendRate: 650, unit: "hour", note: "Two rigs, same price: PS5 with Thrustmaster T248R, Xbox with Logitech G920", order: 1 },
    { id: "play-longer", item: "Play longer, pay less", weekdayRate: null, weekendRate: null, unit: "info", note: "5% off every hour after the first, when you keep playing without a break", order: 2 },
    { id: "student-hour", item: "Student Hour", weekdayRate: null, weekendRate: null, unit: "session", note: "30% off on weekdays, 11 AM to 4 PM, with a valid student ID", order: 3 },
    { id: "chill-pass", item: "Chill-zone pass", weekdayRate: 500, weekendRate: 500, unit: "30 days", note: "30 days of board games, for everyone", order: 4 },
    { id: "library", item: "Safar-e-Siyahi library", weekdayRate: null, weekendRate: null, unit: "free", note: "500+ books, free to read here or borrow", order: 5 },
    { id: "drinks", item: "Coffee and canned drinks", weekdayRate: null, weekendRate: null, unit: "info", note: "Available at the club", order: 6 },
  ],
  events: [
    {
      id: "baithak-2026-12-17",
      title: "Bisaat Baithak: weekly game night",
      startsAt: "2026-12-17T19:00:00+05:30",
      endsAt: "2026-12-17T22:00:00+05:30",
      description: "The first Bisaat Baithak. Come alone or bring friends. We'll find you a table and teach you the game. 20 seats.",
      price: "₹250 per person, with board games and a canned drink",
      bookingUrl: "https://wa.me/919945205694",
      published: true,
    },
    {
      id: "race-week-2026-12-20",
      title: "Race Week: weekly sim racing leaderboard",
      startsAt: "2026-12-15T11:00:00+05:30",
      endsAt: "2026-12-20T22:00:00+05:30",
      description: "Set the fastest lap of the week on our sim rigs. Top of the leaderboard wins a free hour on a rig, valid for two weeks. New track each Tuesday.",
      price: "Free to enter — you pay only for your rig time",
      bookingUrl: "https://wa.me/919945205694",
      published: true,
    },
  ],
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
          body: "Two F1-style cockpits at the same price: one on PS5 with a Thrustmaster T248R wheel, one on Xbox with a Logitech G920. Gran Turismo 7 and F1 25. Read more on the sim racing page.",
        },
        {
          heading: "Board games",
          body: "The chill zone is the middle of the room. Pick a table, open a box and lose track of the afternoon. Coffee and canned drinks are at the counter.",
        },
        {
          heading: "Bisaat Baithak",
          body: "Our weekly game night, every Thursday evening. The Baithak page has the times and the games.",
        },
        {
          heading: "Reading room",
          body: "Long windows, reading lamps and a bookshelf at each end. More than 500 books, free to borrow or read here.",
        },
        {
          heading: "The Pantry",
          body: "Coffee, tea and canned drinks are at the counter by the door, with a few snacks that change through the week. The food and drinks page has what is on today.",
        },
      ],
    },
    {
      slug: "ps5",
      title: "PS5 at Bisaat Club: couch gaming in Frazer Town, Bangalore",
      description: "The PS5 corner at Bisaat Club in Frazer Town, Bangalore. Bean bags and a sofa, up to four players, EA FC 27, GTA 6, Tekken 8 and more. Book by the hour.",
      heading: "PS5 corner",
      intro: "Two screens along the left wall: bean bags at one, a sofa at the other, with room for up to four players on each. One price covers the whole couch.",
      sections: [
        {
          heading: "The setup",
          body: "Two PS5 screens with controllers for everyone. EA FC 27, GTA 6, Tekken 8 and more. Sit back on the bean bags or the sofa and play for as long as you like.",
        },
        {
          heading: "Prices and booking",
          body: "The couch is charged by the hour, one price for the whole couch, with the weekday and weekend rates above. Keep playing without a break and every hour after the first is 5% off. To fix a time, book ahead on the website.",
        },
      ],
    },
    {
      slug: "sim-racing",
      title: "Sim racing in Bangalore: F1 simulator rigs in Frazer Town",
      description: "Two F1-style racing simulator cockpits in Frazer Town, Bangalore: PS5 with a Thrustmaster T248R, Xbox with a Logitech G920. Book a rig by the hour.",
      heading: "Sim racing in Bangalore",
      intro: "Two F1-style cockpits on the far wall of the club, one running on PS5 and one on Xbox. Both cost the same. Come for a quick lap or a long session with friends.",
      sections: [
        {
          heading: "The rigs",
          body: "One cockpit runs on PS5 with a Thrustmaster T248R wheel, the other on Xbox with a Logitech G920. Take whichever suits the game you want.",
        },
        {
          heading: "The games",
          body: "Gran Turismo 7 and F1 25 are the games on the rigs.",
        },
        {
          heading: "Prices and booking",
          body: "Both rigs cost the same, by the hour, with the weekday and weekend rates above. Keep playing without a break and every hour after the first is 5% off. To fix a time, book ahead on the website.",
        },
      ],
    },
    {
      slug: "third-space",
      title: "A third space in Bangalore: play, read and stay, no laptops",
      description: "Bisaat Club is a third space in Frazer Town, Bangalore. Board games, PS5, a free library and no laptops. Stay as long as you like.",
      heading: "A third space in Frazer Town",
      intro: "A third space is somewhere that is neither home nor work, where you can simply be around other people. Bisaat Club is ours: a place to hang out in Bangalore without a laptop in sight.",
      sections: [
        {
          heading: "Stay for hours",
          body: "Stay as long as you like. Pick a table and settle in with friends, or on your own.",
        },
        {
          heading: "No laptops",
          body: "Laptops are not allowed, so the room is for games, books and company. The full house rules are listed above.",
        },
        {
          heading: "Board games and the chill-zone pass",
          body: "The chill zone is where the board games live. A chill-zone pass covers 30 days of board games, and the price is in the list above. On Thursdays, Bisaat Baithak is our game night.",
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
      description: "Bisaat Club prices: PS5 couch ₹300/₹500 an hour, sim racing rigs ₹500/₹650, the ₹500 chill-zone pass, Student Hour and a free library. Frazer Town.",
      heading: "Prices",
      intro: "Gaming is charged by the hour, with weekday and weekend rates. The full list is below.",
      sections: [
        {
          heading: "Per hour",
          body: "The PS5 couch takes up to 4 players, for one price for the whole couch.\n\nThere are two sim racing rigs, PS5 with a Thrustmaster T248R and Xbox with a Logitech G920, and both cost the same.",
        },
        {
          heading: "Offers",
          body: "Play longer, pay less: 5% off every hour after the first, when you keep playing without a break.\n\nStudent Hour: 30% off on weekday afternoons, with a valid student ID. The hours are in the list above.",
        },
        {
          heading: "Board games",
          body: "The chill-zone pass covers 30 days of board games, at the price in the list above.",
        },
        {
          heading: "Library",
          body: "The Safar-e-Siyahi library has 500+ books, free to read here or borrow.",
        },
        {
          heading: "Food and drink",
          body: "Coffee and canned drinks are available at the club.",
        },
        {
          heading: "Payment",
          body: "The ways to pay are shown with the prices above.",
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
      slug: "food",
      title: "Food and drinks at Bisaat Club in Frazer Town, Bangalore",
      description: "Coffee, tea, canned drinks and snacks at the Pantry in Bisaat Club, Frazer Town, Bangalore. See what is available today.",
      heading: "Food and drinks",
      intro: "Everything from the Pantry is served at the counter by the door. The list below is what we have today, and it changes as things come and go.",
      sections: [
        {
          heading: "At the counter",
          body: "Order at the Pantry counter. No outside food, please, so there is room for everyone to settle in.",
        },
      ],
    },
    {
      slug: "baithak",
      title: "Bisaat Baithak: weekly board game night in Frazer Town",
      description: "Bisaat Baithak, our weekly game night: every Thursday, 7 PM to 10 PM, in Frazer Town, Bangalore. ₹250 per person with board games and a drink. 20 seats.",
      heading: "Bisaat Baithak",
      intro: "A night of board games at the club, every week, with new people at every table.",
      sections: [
        {
          heading: "The games",
          body: "Strategy games like Catan, Azul, Dominion, Cashflow, Chess and Battleship; party and word games like Codenames, Skull, Taboo, Funemployed!, Drawing Without Dignity, Trio and Vegetable Stock; UNO and UNO Show 'Em No Mercy; the traditional Indian games Pachisi and Ashta Chamma; and a wooden tumbling tower, tic-tac-toe and jigsaw puzzles of 252 and 1000 pieces.",
        },
      ],
    },
    {
      slug: "race-week",
      title: "Race Week at Bisaat Club: weekly sim racing leaderboard",
      description: "Race Week at Bisaat Club in Frazer Town, Bangalore: set the fastest lap of the week on our sim rigs and the quickest driver wins a free hour.",
      heading: "Race Week",
      intro: "The weekly leaderboard on our sim rigs. Set the fastest lap, and the quickest driver of the week wins a free hour.",
      sections: [
        {
          heading: "The circuit",
          body: "A new track every week, announced on our Instagram Stories each Tuesday.",
        },
        {
          heading: "How it works",
          body: "Book a rig and drive. Your best lap in any session that week counts.",
        },
      ],
    },
    {
      slug: "events",
      title: "Events at Bisaat Club in Frazer Town, Bangalore",
      description: "Upcoming events at Bisaat Club in Frazer Town, Bangalore, posted here and on Instagram.",
      heading: "Events",
      intro: "Upcoming events at the club are listed below, and past ones drop off by themselves.",
      sections: [
        {
          heading: "Staying in the loop",
          body: "When there is nothing listed, check our Instagram for what is coming.",
        },
      ],
    },
    {
      slug: "visit",
      title: "Visit Bisaat Club: address, hours and how to get here",
      description: "How to reach Bisaat Club on Coles Road, Frazer Town, Bangalore: address, directions, hours, parking, payment and house rules. Walk-ins welcome.",
      heading: "Visit Bisaat Club",
      intro: "We are in Frazer Town, Bangalore, and the full address is further down this page. Walk up, pick a zone and stay as long as you like, or book ahead on the website. Walk-ins are welcome, and the details below should get you through the door.",
      sections: [
        {
          heading: "Getting here",
          body: "The full address and a directions button are below. There is street parking only, and none in the building.",
        },
        {
          heading: "Getting up",
          body: "The lift goes to the 4th floor, and then there is one flight of stairs up to the 5th. The club is not step-free, so please plan for the stairs.",
        },
        {
          heading: "Paying and house rules",
          body: "We take the payment methods listed below. The house rules are listed too, and they are there to keep the space pleasant for everyone.",
        },
      ],
      faq: [
        {
          question: "Do I need to book?",
          answer: "No, walk-ins are welcome. Booking ahead is appreciated for a smooth visit, especially at weekends. You can book ahead on the website.",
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
          answer: "No outside food, please. Coffee and canned drinks are available at the club.",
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
