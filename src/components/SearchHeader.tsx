/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Search, SlidersHorizontal, X } from 'lucide-react';

interface SearchFiltersProps {
  announcementType: 'tender' | 'award';
  onAnnouncementTypeChange: (type: 'tender' | 'award') => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  onAdvancedFilterClick: () => void;
  onCustomConditionClick: () => void;
  activeFilterCount: number;
  activeQuickFilter: string;
  onQuickFilterChange: (tag: string) => void;
  onCustomButtonLongPress: (tag: string) => void;
  customButtons: string[];
}

export default function SearchHeader({
  announcementType,
  onAnnouncementTypeChange,
  searchQuery,
  setSearchQuery,
  onAdvancedFilterClick,
  onCustomConditionClick,
  activeFilterCount,
  activeQuickFilter,
  onQuickFilterChange,
  onCustomButtonLongPress,
  customButtons,
}: SearchFiltersProps) {
  const quickFilterTags = [...customButtons, announcementType === 'award' ? '今日決標' : '今日標案'];
  return (
    <div className="sticky top-0 z-40 bg-[#003366] text-white pt-6 pb-4 px-4 shadow-md">
      <div className="max-w-md mx-auto space-y-4">
        <div className="flex justify-between items-center mb-1">
          <span className="font-bold text-lg tracking-tight">標案通 TenderGo</span>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1 group">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-white transition-colors" size={18} />
            <input
              type="text"
              placeholder="搜尋標案名稱..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white/20 border-none rounded-lg py-2.5 pl-10 pr-10 text-sm placeholder:text-white/60 focus:ring-2 focus:ring-white/40 focus:bg-white/30 transition-all outline-none text-white"
            />
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-white/60 hover:text-white"
              >
                <X size={16} />
              </button>
            )}
          </div>
          
          <button 
            onClick={onAdvancedFilterClick}
            className={`relative p-2.5 rounded-lg border transition-all ${
              activeFilterCount > 0 
                ? 'bg-white/30 border-white/40 text-white ring-4 ring-white/10' 
                : 'border-white/20 text-white/80 hover:bg-white/10'
            }`}
          >
            <SlidersHorizontal size={20} />
            {activeFilterCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-orange-500 text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center font-bold">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-xl bg-white/10 p-1" aria-label="公告類型">
          {([
            { value: 'tender', label: '招標公告' },
            { value: 'award', label: '決標公告' },
          ] as const).map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => onAnnouncementTypeChange(option.value)}
              aria-pressed={announcementType === option.value}
              className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                announcementType === option.value
                  ? 'bg-white text-[#003366] shadow-sm'
                  : 'text-white/75 hover:bg-white/10'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
        
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide no-scrollbar">
          {quickFilterTags.map((tag) => (
            <button 
              key={tag}
              onPointerDown={() => {
                if (customButtons.includes(tag)) {
                  const timer = window.setTimeout(() => onCustomButtonLongPress(tag), 500);
                  const clear = () => window.clearTimeout(timer);
                  window.addEventListener('pointerup', clear, { once: true });
                }
              }}
              onClick={() => {
                onQuickFilterChange(tag);
              }}
              className={`whitespace-nowrap px-3.5 py-1.5 rounded-full text-[11px] font-bold transition-colors ${
                tag === activeQuickFilter
                  ? 'bg-white text-[#003366] shadow-sm' 
                  : 'bg-white/10 text-white/80 border border-white/20 hover:bg-white/20'
              }`}
            >
              {tag}
            </button>
          ))}
          <button
            onClick={onCustomConditionClick}
            className="whitespace-nowrap px-3.5 py-1.5 rounded-full text-[11px] font-bold transition-colors bg-[#ffffff26] text-white border border-dashed border-white/50 hover:bg-[#ffffff33]"
          >
            + 自訂篩選標籤
          </button>
        </div>
      </div>
    </div>
  );
}
