// What the home page shows until staff save their own. Every figure and service here is one Local Alike already states.
const CDN = "https://images.squarespace-cdn.com/content/v1/6902e336dcea0518e68ee1f5/";
export type Service = { name: string; image: string; options: { title: string; text: string; href: string }[] };
export type Impact = { value: string; label: string; image: string };

export const SERVICES: Service[] = [
  { name: "For education", image: CDN + "6b202681-7df7-46e0-8853-f393945a63e6/T21A2081_0.jpg", options: [
    { title: "Learning journeys", text: "Hands-on days with local people, outside the classroom.", href: "/contact" },
    { title: "Workshops", text: "Crafts, food and local knowledge taught by the community.", href: "/contact" },
    { title: "Youth programs", text: "Young people learn to run tourism in their own community.", href: "/service" },
  ] },
  { name: "For organizations", image: CDN + "f6bcb6d9-9cb8-485d-b7f6-92533e1ebdf5/%28494%29+%281%29.jpg", options: [
    { title: "Corporate coaching", text: "Understand communities and how a social enterprise works.", href: "/service" },
    { title: "CSR and team trips", text: "Your team works and learns side by side with local people.", href: "/contact" },
    { title: "Impact storytelling", text: "Share your work with communities honestly and clearly.", href: "/service" },
  ] },
  { name: "For government", image: CDN + "e613f80c-edbc-446d-a183-2c5fdc445934/IMG_0018.JPG", options: [
    { title: "Tourism consulting", text: "Assess local needs and plan practical solutions together.", href: "/service" },
    { title: "Community training", text: "Routes, hosting and skills for local tourism teams.", href: "/service" },
    { title: "Monitoring and evaluation", text: "Follow the results after a project ends.", href: "/service" },
  ] },
  { name: "Experience design", image: CDN + "56c77243-9975-47fb-ae76-fa7e78a7bb98/20241203_110049.jpg", options: [
    { title: "Travel experiences", text: "Routes and activities designed with the community.", href: "/trips" },
    { title: "Local products", text: "Crafts and gifts developed from local skills.", href: "/goods" },
    { title: "Food experiences", text: "Menus and cooking workshops with local cooks.", href: "/food" },
  ] },
  { name: "Local events", image: CDN + "1766399806063-D9FMK5600GF1CMXZMEUN/LINE_ALBUM_221268_251222_7.jpg", options: [
    { title: "Community events", text: "Activities that bring your guests and local people together.", href: "/contact" },
    { title: "Local catering", text: "Seasonal dishes made by community cooks.", href: "/food" },
    { title: "Gifts and snacks", text: "Handmade sets for guests and special days.", href: "/goods" },
  ] },
];

export const IMPACTS: Impact[] = [
  { value: "120M", label: "baht has reached communities from products and services", image: CDN + "521f3ef3-fccd-4737-b10d-c5a2eca1dfff/LA_Pong+Huay+Larn_1130.jpg" },
  { value: "300+", label: "communities have learned to manage tourism themselves", image: CDN + "f9dc3bb5-ba55-47d2-87e2-4477aa200061/IMG_3167+%282%29.JPG" },
  { value: "70%", label: "of trip income goes back to the community", image: CDN + "1766484429202-XY682FONGS9XVWPFB8QX/39.png" },
  { value: "1,500", label: "people have improved their service skills", image: CDN + "833c4c0b-f3b5-4aa8-945c-9d44bb8c060d/IMG_4235.jpg" },
  { value: "250+", label: "communities have introduced products from their own culture", image: CDN + "7f02eb5e-0d0e-4af6-a54a-3e4d574054a2/5.jpg" },
  { value: "50+", label: "communities can draw on a community tourism fund", image: CDN + "1766483030920-35L1698BPV8ZKKMUN3HL/24.png" },
];

/** Photos that turn around the top of the home page. */
export const HERO_PHOTOS = [
  CDN + "87572f9d-d072-4d17-98d6-5e12e70dbcc7/PR_Local+Alike_40.jpg",
  CDN + "1766483030920-35L1698BPV8ZKKMUN3HL/24.png",
  CDN + "1766483862149-IF8524ZOKB459YJ95IX2/30.png",
  CDN + "f83336b0-6ac9-4432-a176-93fc039a7e40/%E0%B8%AA%E0%B8%B3%E0%B9%80%E0%B8%99%E0%B8%B2%E0%B8%82%E0%B8%AD%E0%B8%87+1P4A1261.jpg",
  CDN + "1766483023079-G9G2H5MRILMAZ4Y9XGHP/21.png",
  CDN + "1766483855168-LZ3JV1MZ76H06I9ME1KG/28.png",
  CDN + "d8e3de60-57ed-4a22-bc09-e316596bf71e/%28610%29.jpg",
  CDN + "1766399805485-J7M04F1AXJ1V3P1GY0CD/LINE_ALBUM_221268_251222_12.jpg",
  CDN + "205e9095-6804-4159-baff-73c929dfe95c/PN2564111776.jpg",
  CDN + "1766484717912-8B4I24OZ0AUQHUZFYWUK/35.png",
  CDN + "56c77243-9975-47fb-ae76-fa7e78a7bb98/20241203_110049.jpg",
  CDN + "a3f4bfb4-1cce-4e60-89e3-9aac02469b7c/PR_Local+Alike_15.jpg",
];

export type Review = { name: string; role: string; text: string; rating: number; image?: string; href?: string };
/** Made-up reviews that show the layout on the preview page only. They are never shown on the real home page. */
export const SAMPLE_REVIEWS: Review[] = [
  { name: "Emma L.", role: "Solo traveller", rating: 5, text: "I came for the mountains and left with a second family. Our host taught me to cook with whatever was growing that morning." },
  { name: "Daniel K.", role: "Family trip", rating: 5, text: "The kids still talk about feeding the fish and pounding the chilli paste. Nothing felt staged." },
  { name: "Mei T.", role: "Weekend trip", rating: 5, text: "Small group, slow pace and a guide who grew up there. The stories made every stop matter." },
  { name: "Oliver P.", role: "Company outing", rating: 5, text: "Our team cooked, planted and laughed together. It was the best day out we have planned in years." },
  { name: "Sofia R.", role: "Couple trip", rating: 4, text: "Simple rooms, wonderful food and a sky full of stars. Bring a warm jacket in the cool season." },
  { name: "Arthit S.", role: "Photographer", rating: 5, text: "I could take my time. People invited me in, and I learned their names before I took a single photo." },
  { name: "Hana Y.", role: "Craft lover", rating: 5, text: "I dyed and wove a scarf of my own. Now I know how many hours are in each one." },
  { name: "James W.", role: "School group", rating: 5, text: "Students asked better questions in two days here than in a whole term. Clear and well organized." },
  { name: "Priya N.", role: "First visit to Thailand", rating: 5, text: "Booking was easy and everyone knew we were vegetarian. We felt looked after from start to finish." },
  { name: "Lucas B.", role: "Trekking trip", rating: 4, text: "A real walk through the forest with someone who knows every tree. Lunch by the stream was the highlight." },
];
