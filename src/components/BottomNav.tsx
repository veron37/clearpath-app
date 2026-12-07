export type MainTabId = 'dashboard' | 'progress' | 'workout' | 'profile';

interface BottomNavProps {
  activeTab: MainTabId;
  onSelectTab: (tab: MainTabId) => void;
}

export function BottomNav({ activeTab, onSelectTab }: BottomNavProps) {
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      <button
        type="button"
        className={`bottom-nav-item${activeTab === 'dashboard' ? ' active' : ''}`}
        aria-current={activeTab === 'dashboard' ? 'page' : undefined}
        onClick={() => onSelectTab('dashboard')}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1V9.5z" />
        </svg>
        <span>Home</span>
      </button>

      <button
        type="button"
        className={`bottom-nav-item${activeTab === 'progress' ? ' active' : ''}`}
        aria-current={activeTab === 'progress' ? 'page' : undefined}
        onClick={() => onSelectTab('progress')}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 3v18h18" />
          <path d="M7 14l4-4 4 3 5-6" />
        </svg>
        <span>Progress</span>
      </button>

      <button
        type="button"
        className={`bottom-nav-item${activeTab === 'workout' ? ' active' : ''}`}
        aria-current={activeTab === 'workout' ? 'page' : undefined}
        onClick={() => onSelectTab('workout')}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11" />
        </svg>
        <span>Fitness</span>
      </button>

      <button
        type="button"
        className={`bottom-nav-item${activeTab === 'profile' ? ' active' : ''}`}
        aria-current={activeTab === 'profile' ? 'page' : undefined}
        onClick={() => onSelectTab('profile')}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
        <span>Profile</span>
      </button>
    </nav>
  );
}
