import { CalendarPlus, Store, Tag } from 'lucide-react'

// What can be posted to the feed: the feed's bar on the website, the + menu in the app.
export const KINDS = [
  { key: 'event', label: 'Post an event', title: 'New event', Icon: CalendarPlus },
  { key: 'link', label: 'Share a deal', title: 'Share a deal', Icon: Tag },
  { key: 'listing', label: 'Sell my own', title: 'Sell my own', Icon: Store },
]


// The app's + on Social (CIQ-308): the top bar fires this, SocialSection opens its Create sheet.
export const OPEN_SOCIAL_CREATE = 'ciq:open-social-create'
