// Search and filter UI for the tab headers. Split by concern:
//   context        shared state and hooks
//   root           MediaSearchRoot (provider + filter menu)
//   headers        tab headers, buttons and the search bar
//   feed-filter    Feed tab dropdown
//   filter-sheet   Library/Explore filter sheet
//   sheet-parts    building blocks of the sheet
//   saved-filters  saved filter storage, rows and dialog
//   date-rules     date rule cards and wheel picker
export { useMediaQuery, useMediaSearch, type BrowseFilters } from './context';
export {
  ExploreSearchHeader,
  FeedHeader,
  LibrarySearchHeader,
  SettingsSearchHeader,
  TabSearchHeader,
} from './headers';
export { MediaSearchRoot } from './root';
