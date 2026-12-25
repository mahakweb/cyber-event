import React from 'react';

export interface SolarIconProps {
  name: string;
  className?: string;
  size?: number;
}

/**
 * Dazzle Line Icons (MIT License - https://www.svgrepo.com/collection/dazzle-line-icons/)
 * Unified 24x24 rounded line icon set with consistent stroke weight.
 */
export const SolarIcon: React.FC<SolarIconProps> = ({ name, className = 'w-5 h-5', size = 24 }) => {
  const baseProps = {
    className: `shrink-0 ${className}`,
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  switch (name) {
    case 'shield':
      return (
        <svg {...baseProps}>
          <path d="M12 3L4 6.5V11.5C4 16.5 7.5 20.5 12 22C16.5 20.5 20 16.5 20 11.5V6.5L12 3Z" />
          <path d="M9 12L11 14L15 10" />
        </svg>
      );
    case 'ticket':
      return (
        <svg {...baseProps}>
          <path d="M3 9V7C3 5.89543 3.89543 5 5 5H19C20.1046 5 21 5.89543 21 7V9C19.3431 9 18 10.3431 18 12C18 13.6569 19.3431 15 21 15V17C21 18.1046 20.1046 19 19 19H5C3.89543 19 3 18.1046 3 17V15C4.65685 15 6 13.6569 6 12C6 10.3431 4.65685 9 3 9Z" />
          <path d="M10 9V10M10 14V15M10 12V12.01" />
        </svg>
      );
    case 'trophy':
      return (
        <svg {...baseProps}>
          <path d="M8 21H16" />
          <path d="M12 17V21" />
          <path d="M7 4H17V10C17 12.7614 14.7614 15 12 15C9.23858 15 7 12.7614 7 10V4Z" />
          <path d="M7 6H4V8C4 9.65685 5.34315 11 7 11" />
          <path d="M17 6H20V8C20 9.65685 18.6569 11 17 11" />
        </svg>
      );
    case 'gift':
      return (
        <svg {...baseProps}>
          <rect x="3" y="8" width="18" height="4" rx="1" />
          <path d="M12 8V21" />
          <path d="M19 12V19C19 20.1046 18.1046 21 17 21H7C5.89543 21 5 20.1046 5 19V12" />
          <path d="M7.5 8C6.11929 8 5 6.88071 5 5.5C5 4.11929 6.11929 3 7.5 3C9.75 3 12 5.5 12 8" />
          <path d="M16.5 8C17.8807 8 19 6.88071 19 5.5C19 4.11929 17.8807 3 16.5 3C14.25 3 12 5.5 12 8" />
        </svg>
      );
    case 'settings':
      return (
        <svg {...baseProps}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15C19.2669 15.3016 19.2272 15.6362 19.286 15.9606C19.3448 16.285 19.4995 16.5843 19.73 16.82L19.79 16.88C20.1656 17.2551 20.3766 17.7642 20.3766 18.295C20.3766 18.8258 20.1656 19.3349 19.79 19.71C19.4149 20.0856 18.9058 20.2966 18.375 20.2966C17.8442 20.2966 17.3351 20.0856 16.96 19.71L16.9 19.65C16.6643 19.4195 16.365 19.2648 16.0406 19.206C15.7162 19.1472 15.3816 19.1869 15.08 19.32C14.7842 19.4468 14.532 19.6572 14.3543 19.9255C14.1766 20.1938 14.0813 20.5082 14.08 20.83V21C14.08 22.1046 13.1846 23 12.08 23C10.9754 23 10.08 22.1046 10.08 21V20.91C10.0723 20.579 9.96512 20.258 9.77251 19.9887C9.5799 19.7194 9.31074 19.5143 9 19.4C8.69838 19.2669 8.36381 19.2272 8.03941 19.286C7.71502 19.3448 7.41568 19.4995 7.18 19.73L7.12 19.79C6.74485 20.1656 6.23582 20.3766 5.705 20.3766C5.17418 20.3766 4.66515 20.1656 4.29 19.79C3.91445 19.4149 3.70343 18.9058 3.70343 18.375C3.70343 17.8442 3.91445 17.3351 4.29 16.96L4.35 16.9C4.58054 16.6643 4.73519 16.365 4.794 16.0406C4.85282 15.7162 4.81312 15.3816 4.68 15.08C4.55324 14.7842 4.34276 14.532 4.07447 14.3543C3.80618 14.1766 3.49179 14.0813 3.17 14.08H3C1.89543 14.08 1 13.1846 1 12.08C1 10.9754 1.89543 10.08 3 10.08H3.09C3.42099 10.0723 3.742 9.96512 4.0113 9.77251C4.28059 9.5799 4.48572 9.31074 4.6 9C4.73312 8.69838 4.77282 8.36381 4.714 8.03941C4.65519 7.71502 4.50054 7.41568 4.27 7.18L4.21 7.12C3.83445 6.74485 3.62343 6.23582 3.62343 5.705C3.62343 5.17418 3.83445 4.66515 4.21 4.29C4.58515 3.91445 5.09418 3.70343 5.625 3.70343C6.15582 3.70343 6.66485 3.91445 7.04 4.29L7.1 4.35C7.33568 4.58054 7.63502 4.73519 7.95941 4.794C8.28381 4.85282 8.61838 4.81312 8.92 4.68H9C9.29577 4.55324 9.54802 4.34276 9.72569 4.07447C9.90337 3.80618 9.99872 3.49179 10 3.17V3C10 1.89543 10.8954 1 12 1C13.1046 1 14 1.89543 14 3V3.09C14.0013 3.41179 14.0966 3.72618 14.2743 3.99447C14.452 4.26276 14.7042 4.47324 15 4.6C15.3016 4.73312 15.6362 4.77282 15.9606 4.714C16.285 4.65519 16.5843 4.50054 16.82 4.27L16.88 4.21C17.2551 3.83445 17.7642 3.62343 18.295 3.62343C18.8258 3.62343 19.3349 3.83445 19.71 4.21C20.0856 4.58515 20.2966 5.09418 20.2966 5.625C20.2966 6.15582 20.0856 6.66485 19.71 7.04L19.65 7.1C19.4195 7.33568 19.2648 7.63502 19.206 7.95941C19.1472 8.28381 19.1869 8.61838 19.32 8.92V9C19.4468 9.29577 19.6572 9.54802 19.9255 9.72569C20.1938 9.90337 20.5082 9.99872 20.83 10H21C22.1046 10 23 10.8954 23 12C23 13.1046 22.1046 14 21 14H20.91C20.5882 14.0013 20.2738 14.0966 20.0055 14.2743C19.7372 14.452 19.5268 14.7042 19.4 15Z" />
        </svg>
      );
    case 'home':
      return (
        <svg {...baseProps}>
          <path d="M4 10.5L12 4L20 10.5V19C20 20.1046 19.1046 21 18 21H6C4.89543 21 4 20.1046 4 19V10.5Z" />
          <path d="M9.5 21V14.5C9.5 13.9477 9.94772 13.5 10.5 13.5H13.5C14.0523 13.5 14.5 13.9477 14.5 14.5V21" />
        </svg>
      );
    case 'sun':
      return (
        <svg {...baseProps}>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 3V5M12 19V21M3 12H5M19 12H21M5.64 5.64L7.05 7.05M16.95 16.95L18.36 18.36M5.64 18.36L7.05 16.95M16.95 7.05L18.36 5.64" />
        </svg>
      );
    case 'moon':
      return (
        <svg {...baseProps}>
          <path d="M20.5 14.5C19.2 15.1 17.8 15.4 16.3 15.4C11.2 15.4 7.1 11.3 7.1 6.2C7.1 4.9 7.4 3.6 7.9 2.5C4.8 4 2.7 7.2 2.7 11C2.7 16.2 6.9 20.4 12.1 20.4C16 20.4 19.3 18 20.5 14.5Z" />
        </svg>
      );
    case 'monitor':
      return (
        <svg {...baseProps}>
          <rect x="3" y="4" width="18" height="12" rx="2" />
          <path d="M8 20H16" />
          <path d="M12 16V20" />
        </svg>
      );
    case 'users':
      return (
        <svg {...baseProps}>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M3 20C3 16.6863 5.68629 14 9 14C12.3137 14 15 16.6863 15 20" />
          <path d="M16 5.1C17.4 5.6 18.5 7 18.5 8.5C18.5 10 17.4 11.4 16 11.9" />
          <path d="M18 14.5C19.8 15.4 21 17.3 21 19.5V20" />
        </svg>
      );
    case 'database':
      return (
        <svg {...baseProps}>
          <ellipse cx="12" cy="6" rx="8" ry="3" />
          <path d="M4 6V12C4 13.6569 7.58172 15 12 15C16.4183 15 20 13.6569 20 12V6" />
          <path d="M4 12V18C4 19.6569 7.58172 21 12 21C16.4183 21 20 19.6569 20 18V12" />
        </svg>
      );
    case 'file-text':
      return (
        <svg {...baseProps}>
          <path d="M14 3H7C5.89543 3 5 3.89543 5 5V19C5 20.1046 5.89543 21 7 21H17C18.1046 21 19 20.1046 19 19V8L14 3Z" />
          <path d="M14 3V8H19" />
          <path d="M9 13H15M9 17H13" />
        </svg>
      );
    case 'trash':
      return (
        <svg {...baseProps}>
          <path d="M4 7H20" />
          <path d="M10 11V16M14 11V16" />
          <path d="M6 7L7 19C7 20.1046 7.89543 21 9 21H15C16.1046 21 17 20.1046 17 19L18 7" />
          <path d="M9 7V5C9 4.44772 9.44772 4 10 4H14C14.5523 4 15 4.44772 15 5V7" />
        </svg>
      );
    case 'plus':
      return (
        <svg {...baseProps}>
          <path d="M12 5V19M5 12H19" />
        </svg>
      );
    case 'edit':
      return (
        <svg {...baseProps}>
          <path d="M11 5H6C4.89543 5 4 5.89543 4 7V18C4 19.1046 4.89543 20 6 20H17C18.1046 20 19 19.1046 19 18V13" />
          <path d="M17.5 3.5C18.3284 2.67157 19.6716 2.67157 20.5 3.5C21.3284 4.32843 21.3284 5.67157 20.5 6.5L12 15L8.5 15.5L9 12L17.5 3.5Z" />
        </svg>
      );
    case 'logout':
      return (
        <svg {...baseProps}>
          <path d="M10 20H6C4.89543 20 4 19.1046 4 18V6C4 4.89543 4.89543 4 6 4H10" />
          <path d="M16 16L20 12L16 8" />
          <path d="M20 12H9" />
        </svg>
      );
    case 'download':
      return (
        <svg {...baseProps}>
          <path d="M4 16V18C4 19.1046 4.89543 20 6 20H18C19.1046 20 20 19.1046 20 18V16" />
          <path d="M12 4V15M12 15L8 11M12 15L16 11" />
        </svg>
      );
    case 'alert-circle':
      return (
        <svg {...baseProps}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8V12.5" />
          <path d="M12 16H12.01" />
        </svg>
      );
    case 'check-circle':
      return (
        <svg {...baseProps}>
          <circle cx="12" cy="12" r="9" />
          <path d="M8.5 12.5L11 15L15.5 9.5" />
        </svg>
      );
    case 'calendar':
      return (
        <svg {...baseProps}>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M16 3V7M8 3V7M3 10H21" />
        </svg>
      );
    case 'clock':
      return (
        <svg {...baseProps}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7V12L15.5 14" />
        </svg>
      );
    case 'map-pin':
      return (
        <svg {...baseProps}>
          <path d="M12 21C15.5 17.4 19 14.1764 19 10.2C19 6.22355 15.866 3 12 3C8.13401 3 5 6.22355 5 10.2C5 14.1764 8.5 17.4 12 21Z" />
          <circle cx="12" cy="10" r="2.5" />
        </svg>
      );
    case 'user':
      return (
        <svg {...baseProps}>
          <circle cx="12" cy="8" r="4" />
          <path d="M5 20C5 16.6863 8.13401 14 12 14C15.866 14 19 16.6863 19 20" />
        </svg>
      );
    case 'phone':
      return (
        <svg {...baseProps}>
          <path d="M5 4H9L11 9L8.5 10.5C9.57096 12.6715 11.3285 14.429 13.5 15.5L15 13L20 15V19C20 20.1046 19.1046 21 18 21C10.268 21 4 14.732 4 7C4 5.89543 4.89543 5 6 5" />
        </svg>
      );
    case 'credit-card':
      return (
        <svg {...baseProps}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 10H21" />
          <path d="M7 15H11" />
        </svg>
      );
    case 'printer':
      return (
        <svg {...baseProps}>
          <path d="M7 9V4H17V9" />
          <path d="M7 17H5C3.89543 17 3 16.1046 3 15V11C3 9.89543 3.89543 9 5 9H19C20.1046 9 21 9.89543 21 11V15C21 16.1046 20.1046 17 19 17H17" />
          <rect x="7" y="14" width="10" height="6" rx="1" />
        </svg>
      );
    case 'arrow-right':
      return (
        <svg {...baseProps}>
          <path d="M5 12H19M19 12L13 6M19 12L13 18" />
        </svg>
      );
    case 'arrow-left':
      return (
        <svg {...baseProps}>
          <path d="M19 12H5M5 12L11 6M5 12L11 18" />
        </svg>
      );
    case 'award':
      return (
        <svg {...baseProps}>
          <circle cx="12" cy="9" r="6" />
          <path d="M8.5 14L7 21L12 18.5L17 21L15.5 14" />
        </svg>
      );
    case 'sparkles':
      return (
        <svg {...baseProps}>
          <path d="M12 3L13.8 8.2L19 10L13.8 11.8L12 17L10.2 11.8L5 10L10.2 8.2L12 3Z" />
          <path d="M18.5 15.5L19.3 17.7L21.5 18.5L19.3 19.3L18.5 21.5L17.7 19.3L15.5 18.5L17.7 17.7L18.5 15.5Z" />
        </svg>
      );
    case 'building':
      return (
        <svg {...baseProps}>
          <rect x="4" y="3" width="16" height="18" rx="2" />
          <path d="M9 21V17H15V21" />
          <path d="M8 7H9M15 7H16M8 11H9M15 11H16M11.5 7H12.5M11.5 11H12.5" />
        </svg>
      );
    case 'x':
      return (
        <svg {...baseProps}>
          <path d="M18 6L6 18M6 6L18 18" />
        </svg>
      );
    case 'upload':
      return (
        <svg {...baseProps}>
          <path d="M4 16V18C4 19.1046 4.89543 20 6 20H18C19.1046 20 20 19.1046 20 18V16" />
          <path d="M12 15V4M12 4L8 8M12 4L16 8" />
        </svg>
      );
    case 'chevron-left':
      return (
        <svg {...baseProps}>
          <path d="M15 6L9 12L15 18" />
        </svg>
      );
    case 'chevron-right':
      return (
        <svg {...baseProps}>
          <path d="M9 6L15 12L9 18" />
        </svg>
      );
    case 'arrow-up':
      return (
        <svg {...baseProps}>
          <path d="M12 19V5M12 5L6 11M12 5L18 11" />
        </svg>
      );
    case 'arrow-down':
      return (
        <svg {...baseProps}>
          <path d="M12 5V19M12 19L6 13M12 19L18 13" />
        </svg>
      );
    case 'presentation':
      return (
        <svg {...baseProps}>
          <rect x="3" y="4" width="18" height="12" rx="2" />
          <path d="M12 16V20M8 20H16M8 12L11 9L13.5 11.5L16.5 8" />
        </svg>
      );
    case 'layers':
      return (
        <svg {...baseProps}>
          <path d="M12 3L3 8L12 13L21 8L12 3Z" />
          <path d="M3 13L12 18L21 13" />
          <path d="M3 17.5L12 22L21 17.5" />
        </svg>
      );
    case 'lock':
      return (
        <svg {...baseProps}>
          <rect x="5" y="11" width="14" height="10" rx="2" />
          <path d="M8 11V8C8 5.79086 9.79086 4 12 4C14.2091 4 16 5.79086 16 8V11" />
          <circle cx="12" cy="16" r="1" />
        </svg>
      );
    case 'refresh':
      return (
        <svg {...baseProps}>
          <path d="M4 12A8 8 0 0 1 18.5 7.5L20 9" />
          <path d="M20 4V9H15" />
          <path d="M20 12A8 8 0 0 1 5.5 16.5L4 15" />
          <path d="M4 20V15H9" />
        </svg>
      );
    case 'eye':
      return (
        <svg {...baseProps}>
          <path d="M2 12C4.5 7.5 8 5.5 12 5.5C16 5.5 19.5 7.5 22 12C19.5 16.5 16 18.5 12 18.5C8 18.5 4.5 16.5 2 12Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    case 'eye-off':
      return (
        <svg {...baseProps}>
          <path d="M3 3L21 21" />
          <path d="M10.5 10.6C10.18 10.97 10 11.46 10 12C10 13.1 10.9 14 12 14C12.54 14 13.03 13.82 13.4 13.5" />
          <path d="M9.9 5.7C10.58 5.57 11.28 5.5 12 5.5C16 5.5 19.5 7.5 22 12C21.2 13.45 20.2 14.7 19.1 15.65" />
          <path d="M6.4 6.9C4.7 8.1 3.2 9.8 2 12C4.5 16.5 8 18.5 12 18.5C13.6 18.5 15.1 18.1 16.5 17.4" />
        </svg>
      );
    case 'compass':
      return (
        <svg {...baseProps}>
          <circle cx="12" cy="12" r="9" />
          <path d="M16 8L14 14L8 16L10 10L16 8Z" />
        </svg>
      );
    case 'target':
      return (
        <svg {...baseProps}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="1.5" />
        </svg>
      );
    case 'activity':
      return (
        <svg {...baseProps}>
          <path d="M3 12H7L10 5L14 19L17 12H21" />
        </svg>
      );
    case 'book-open':
      return (
        <svg {...baseProps}>
          <path d="M12 6C10.2 4.7 7.8 4 5 4H3V18H5C7.8 18 10.2 18.7 12 20C13.8 18.7 16.2 18 19 18H21V4H19C16.2 4 13.8 4.7 12 6Z" />
          <path d="M12 6V20" />
        </svg>
      );
    case 'cpu':
      return (
        <svg {...baseProps}>
          <rect x="6" y="6" width="12" height="12" rx="2" />
          <rect x="9.5" y="9.5" width="5" height="5" rx="0.5" />
          <path d="M9 3V6M15 3V6M9 18V21M15 18V21M3 9H6M3 15H6M18 9H21M18 15H21" />
        </svg>
      );
    case 'network':
      return (
        <svg {...baseProps}>
          <circle cx="12" cy="5" r="2.5" />
          <circle cx="5" cy="19" r="2.5" />
          <circle cx="19" cy="19" r="2.5" />
          <path d="M12 7.5V12M12 12L6.8 17.2M12 12L17.2 17.2" />
        </svg>
      );
    case 'list':
      return (
        <svg {...baseProps}>
          <path d="M9 6H20M9 12H20M9 18H20" />
          <circle cx="5" cy="6" r="1" />
          <circle cx="5" cy="12" r="1" />
          <circle cx="5" cy="18" r="1" />
        </svg>
      );
    case 'zoom-in':
      return (
        <svg {...baseProps}>
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21L16.5 16.5M11 8V14M8 11H14" />
        </svg>
      );
    case 'zoom-out':
      return (
        <svg {...baseProps}>
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21L16.5 16.5M8 11H14" />
        </svg>
      );
    case 'rotate-phone':
      return (
        <svg {...baseProps}>
          <rect x="3" y="8" width="12" height="8" rx="1.5" />
          <path d="M16 4C19 4.8 21 7.6 21 11" />
          <path d="M18.5 10L21 11.5L22 8.8" />
          <path d="M6 19.5H12" />
        </svg>
      );
    case 'maximize':
      return (
        <svg {...baseProps}>
          <path d="M8 3H5C3.9 3 3 3.9 3 5V8M16 3H19C20.1 3 21 3.9 21 5V8M21 16V19C21 20.1 20.1 21 19 21H16M3 16V19C3 20.1 3.9 21 5 21H8" />
        </svg>
      );
    case 'minimize':
      return (
        <svg {...baseProps}>
          <path d="M8 3V6C8 7.1 7.1 8 6 8H3M16 3V6C16 7.1 16.9 8 18 8H21M21 16H18C16.9 16 16 16.9 16 18V21M3 16H6C7.1 16 8 16.9 8 18V21" />
        </svg>
      );
    case 'copy':
      return (
        <svg {...baseProps}>
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path d="M5 15H4C2.9 15 2 14.1 2 13V4C2 2.9 2.9 2 4 2H13C14.1 2 15 2.9 15 4V5" />
        </svg>
      );
    case 'external-link':
      return (
        <svg {...baseProps}>
          <path d="M14 4H20V10" />
          <path d="M10 14L20 4" />
          <path d="M20 14V19C20 20.1 19.1 21 18 21H5C3.9 21 3 20.1 3 19V6C3 4.9 3.9 4 5 4H10" />
        </svg>
      );
    case 'mic':
      return (
        <svg {...baseProps}>
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11C5 14.866 8.13401 18 12 18C15.866 18 19 14.866 19 11" />
          <path d="M12 18V21M9 21H15" />
        </svg>
      );
    case 'coffee':
      return (
        <svg {...baseProps}>
          <path d="M4 9H16V15C16 18.3137 13.3137 21 10 21C6.68629 21 4 18.3137 4 15V9Z" />
          <path d="M16 10H18C19.6569 10 21 11.3431 21 13C21 14.6569 19.6569 16 18 16H16" />
          <path d="M7 3V6M10 2V6M13 3V6" />
        </svg>
      );
    case 'flag':
      return (
        <svg {...baseProps}>
          <path d="M5 21V4" />
          <path d="M5 4H16L14 8.5L16 13H5" />
        </svg>
      );
    case 'play':
      return (
        <svg {...baseProps}>
          <polygon points="7,5 19,12 7,19" />
        </svg>
      );
    case 'check':
      return (
        <svg {...baseProps}>
          <path d="M5 13L9.5 17.5L19 7" />
        </svg>
      );
    default:
      return null;
  }
};
