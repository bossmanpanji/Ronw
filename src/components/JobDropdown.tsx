import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';
import { JOBS, type JobOption } from '../constants/jobs';
import { JobIcon } from './JobIcon';

interface JobDropdownProps {
  value: string;
  onChange: (jobName: string) => void;
  onBlur?: () => void;
  disabled?: boolean;
  error?: string;
}

interface DropdownCoords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxListHeight: number;
}

export function JobDropdown({
  value,
  onChange,
  onBlur,
  disabled = false,
  error,
}: JobDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [searchQuery, setSearchQuery] = useState('');
  const [menuCoords, setMenuCoords] = useState<DropdownCoords | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const labelId = useId();
  const listboxId = useId();
  const errorId = useId();

  const selectedJob: JobOption | undefined = JOBS.find((item) => item.name === value);

  const filteredJobs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return JOBS;
    return JOBS.filter(
      (item) =>
        item.name.toLowerCase().includes(query) || item.group.toLowerCase().includes(query),
    );
  }, [searchQuery]);

  const selectedFilteredIndex = filteredJobs.findIndex((item) => item.name === value);

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;
    const spaceBelow = viewportHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < 220 && spaceAbove > spaceBelow;

    const width = Math.min(rect.width, viewportWidth - 16);
    const left = Math.max(8, Math.min(rect.left, viewportWidth - width - 8));
    const availableSpace = Math.max(150, openUpward ? spaceAbove : spaceBelow);
    const maxListHeight = Math.max(120, Math.min(288, availableSpace - 64));

    if (openUpward) {
      setMenuCoords({
        bottom: viewportHeight - rect.top + 6,
        left,
        width,
        maxListHeight,
      });
    } else {
      setMenuCoords({
        top: rect.bottom + 6,
        left,
        width,
        maxListHeight,
      });
    }
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) {
      setMenuCoords(null);
      return;
    }

    updateMenuPosition();

    window.addEventListener('resize', updateMenuPosition);
    window.addEventListener('scroll', updateMenuPosition, true);
    return () => {
      window.removeEventListener('resize', updateMenuPosition);
      window.removeEventListener('scroll', updateMenuPosition, true);
    };
  }, [isOpen, updateMenuPosition]);

  useEffect(() => {
    if (!isOpen) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      const inTrigger = containerRef.current?.contains(target) ?? false;
      const inMenu = dropdownRef.current?.contains(target) ?? false;
      if (!inTrigger && !inMenu) {
        setIsOpen(false);
        setSearchQuery('');
        onBlur?.();
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isOpen, onBlur]);

  useEffect(() => {
    if (isOpen && activeIndex >= 0) {
      optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
    }
  }, [isOpen, activeIndex]);

  function openDropdown(initialIndex?: number) {
    if (disabled) return;
    setSearchQuery('');
    const fullIndex = JOBS.findIndex((item) => item.name === value);
    const fallbackIndex = fullIndex >= 0 ? fullIndex : 0;
    setActiveIndex(initialIndex !== undefined ? initialIndex : fallbackIndex);
    setIsOpen(true);
  }

  function closeDropdown(returnFocus: boolean) {
    setIsOpen(false);
    setSearchQuery('');
    if (returnFocus) {
      triggerRef.current?.focus();
    }
  }

  function selectByIndex(index: number) {
    const chosen = filteredJobs[index];
    if (!chosen) return;
    onChange(chosen.name);
    closeDropdown(true);
  }

  function handleNavigationKeyDown(
    event: KeyboardEvent<HTMLButtonElement | HTMLInputElement>,
    allowSpaceSelect: boolean,
  ) {
    if (disabled) return;

    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault();
        if (!isOpen) {
          openDropdown(selectedFilteredIndex >= 0 ? selectedFilteredIndex : 0);
        } else if (filteredJobs.length > 0) {
          setActiveIndex((prev) => (prev + 1) % filteredJobs.length);
        }
        break;
      }
      case 'ArrowUp': {
        event.preventDefault();
        if (!isOpen) {
          openDropdown(
            selectedFilteredIndex >= 0 ? selectedFilteredIndex : filteredJobs.length - 1,
          );
        } else if (filteredJobs.length > 0) {
          setActiveIndex((prev) => (prev <= 0 ? filteredJobs.length - 1 : prev - 1));
        }
        break;
      }
      case 'Home': {
        if (isOpen && allowSpaceSelect && filteredJobs.length > 0) {
          event.preventDefault();
          setActiveIndex(0);
        }
        break;
      }
      case 'End': {
        if (isOpen && allowSpaceSelect && filteredJobs.length > 0) {
          event.preventDefault();
          setActiveIndex(filteredJobs.length - 1);
        }
        break;
      }
      case 'Enter': {
        event.preventDefault();
        if (!isOpen) {
          openDropdown();
        } else if (activeIndex >= 0 && filteredJobs[activeIndex]) {
          selectByIndex(activeIndex);
        } else if (filteredJobs.length === 1) {
          selectByIndex(0);
        } else {
          closeDropdown(true);
        }
        break;
      }
      case ' ': {
        if (!allowSpaceSelect) return;
        event.preventDefault();
        if (!isOpen) {
          openDropdown();
        } else if (activeIndex >= 0 && filteredJobs[activeIndex]) {
          selectByIndex(activeIndex);
        } else {
          closeDropdown(true);
        }
        break;
      }
      case 'Escape': {
        if (isOpen) {
          event.preventDefault();
          closeDropdown(true);
          onBlur?.();
        }
        break;
      }
      case 'Tab': {
        if (isOpen && event.currentTarget === searchInputRef.current && event.shiftKey) {
          return;
        }
        if (isOpen && event.currentTarget === triggerRef.current && !event.shiftKey) {
          return;
        }
        if (isOpen) {
          setIsOpen(false);
          setSearchQuery('');
          onBlur?.();
        }
        break;
      }
    }
  }

  const activeOptionId =
    isOpen && activeIndex >= 0 && filteredJobs[activeIndex]
      ? `${listboxId}-option-${activeIndex}`
      : undefined;

  return (
    <div ref={containerRef} className="relative">
      <label
        id={labelId}
        htmlFor={`${listboxId}-trigger`}
        className="block text-sm font-semibold text-slate-800 mb-1.5"
      >
        Job
      </label>

      <button
        ref={triggerRef}
        id={`${listboxId}-trigger`}
        type="button"
        disabled={disabled}
        aria-labelledby={labelId}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-activedescendant={activeOptionId}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        onBlur={(e) => {
          const related = e.relatedTarget as Node | null;
          if (
            !isOpen &&
            !containerRef.current?.contains(related) &&
            !dropdownRef.current?.contains(related)
          ) {
            onBlur?.();
          }
        }}
        onClick={() => {
          if (isOpen) {
            closeDropdown(false);
            onBlur?.();
          } else {
            openDropdown();
          }
        }}
        onKeyDown={(e) => handleNavigationKeyDown(e, true)}
        style={
          selectedJob
            ? {
                backgroundColor: selectedJob.color,
                color: selectedJob.textColor,
                borderColor: selectedJob.color,
              }
            : undefined
        }
        className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-left text-base font-medium flex items-center justify-between gap-3 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] focus-visible:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed ${
          selectedJob
            ? 'shadow-xs'
            : error
              ? 'bg-white border-red-400 text-slate-500 hover:border-red-500'
              : 'bg-white border-slate-300 text-slate-500 hover:border-slate-400'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0 truncate">
          {selectedJob ? (
            <>
              <JobIcon
                job={selectedJob}
                sizeClass="w-6 h-6"
                roundedClass="rounded-md"
                className="bg-white/90 p-0.5 border border-black/10"
              />
              <span className="font-semibold truncate">{selectedJob.name}</span>
            </>
          ) : (
            <span>Pilih job karakter kamu</span>
          )}
        </span>

        <ChevronDown
          aria-hidden="true"
          className={`w-5 h-5 shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen &&
        menuCoords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={dropdownRef}
            style={{
              top: menuCoords.top,
              bottom: menuCoords.bottom,
              left: menuCoords.left,
              width: menuCoords.width,
            }}
            className="fixed z-[120] bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden"
          >
            <div className="p-2 border-b border-slate-100 bg-slate-50/70">
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={(e) => handleNavigationKeyDown(e, false)}
                  placeholder="Cari job (contoh: Knight, Wizard, Kanos)..."
                  aria-label="Cari job"
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
                />
              </div>
            </div>

            <div
              id={listboxId}
              role="listbox"
              aria-labelledby={labelId}
              tabIndex={-1}
              style={{ maxHeight: menuCoords.maxListHeight }}
              className="py-1.5 overflow-y-auto focus:outline-none"
            >
              {filteredJobs.length === 0 ? (
                <div className="px-4 py-6 text-center text-sm text-slate-500">
                  Job tidak ditemukan.
                </div>
              ) : (
                filteredJobs.map((job, index) => {
                  const isSelected = job.name === value;
                  const isActive = index === activeIndex;
                  const prevGroup = index > 0 ? filteredJobs[index - 1]?.group : null;
                  const showGroupHeader = job.group !== prevGroup;

                  return (
                    <div key={job.name} role="none">
                      {showGroupHeader && (
                        <div
                          role="presentation"
                          className={`px-3.5 pt-2 pb-1 text-xs font-semibold text-slate-400 ${
                            index > 0 ? 'border-t border-slate-100 mt-1' : ''
                          }`}
                        >
                          {job.group}
                        </div>
                      )}
                      <button
                        ref={(el) => {
                          optionRefs.current[index] = el;
                        }}
                        id={`${listboxId}-option-${index}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        tabIndex={-1}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => selectByIndex(index)}
                        className={`w-full min-h-[44px] px-3.5 py-2 text-left text-sm flex items-center justify-between gap-3 transition-colors ${
                          isActive ? 'bg-slate-100' : 'bg-white hover:bg-slate-50'
                        } ${isSelected ? 'font-semibold text-slate-900' : 'font-medium text-slate-800'}`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <JobIcon
                            job={job}
                            sizeClass="w-6 h-6"
                            roundedClass="rounded-md"
                            className="bg-slate-50 border border-slate-200/80 p-0.5"
                          />
                          <span className="truncate">{job.name}</span>
                        </span>

                        {isSelected && (
                          <Check aria-hidden="true" className="w-4 h-4 text-[#3730A3] shrink-0" />
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>,
          document.body,
        )}

      {error && (
        <p id={errorId} className="mt-1.5 text-xs font-medium text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
