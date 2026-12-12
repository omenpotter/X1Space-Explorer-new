import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { base44 } from '@/api/base44Client';

// Only the page names are needed here. Importing pages.config.js would import every page eagerly and put the whole
// app (and the chart library) into the first download; the glob below lists the files without loading them.
const PAGE_NAMES = Object.keys(import.meta.glob('../pages/*.jsx')).map((f) => f.replace('../pages/', '').replace('.jsx', ''));
const MAIN_PAGE = 'Dashboard';

export default function NavigationTracker() {
    const location = useLocation();
    const { isAuthenticated } = useAuth();
    const mainPageKey = PAGE_NAMES.includes(MAIN_PAGE) ? MAIN_PAGE : PAGE_NAMES[0];

    // Post navigation changes to parent window
    useEffect(() => {
        window.parent?.postMessage({
            type: "app_changed_url",
            url: window.location.href
        }, '*');
    }, [location]);

    // Log user activity when navigating to a page
    useEffect(() => {
        // Extract page name from pathname
        const pathname = location.pathname;
        let pageName;
        
        if (pathname === '/' || pathname === '') {
            pageName = mainPageKey;
        } else {
            // Remove leading slash and get the first segment
            const pathSegment = pathname.replace(/^\//, '').split('/')[0];
            
            // Try case-insensitive lookup in Pages config
            const matchedKey = PAGE_NAMES.find(
                key => key.toLowerCase() === pathSegment.toLowerCase()
            );
            
            pageName = matchedKey || null;
        }

        if (isAuthenticated && pageName) {
            base44.appLogs.logUserInApp(pageName).catch(() => {
                // Silently fail - logging shouldn't break the app
            });
        }
    }, [location, isAuthenticated, mainPageKey]);

    return null;
}