<?php
if (!defined('ABSPATH')) exit;

/**
 * The site's top menu as a native WordPress menu (מראה ← תפריטים), at the location "תפריט עליון באתר".
 * The REST settings send its items as nav_links, so the header follows the menu; until a menu is set there,
 * the old field "תפריט עליון" (תוכן האתר ← כללי) still applies.
 */
const STRIPLINE_MENU_LOCATION = 'stripline_header';

add_action('after_setup_theme', function () {
    // Registering a location also turns on מראה ← תפריטים, even under a block theme.
    register_nav_menus([STRIPLINE_MENU_LOCATION => 'תפריט עליון באתר']);
}, 20);

/** The menu's top-level items as [label, href]; null when no menu is set at the location (or it is empty). */
function stripline_menu_links(): ?array {
    $locations = get_nav_menu_locations();
    $menu_id = $locations[STRIPLINE_MENU_LOCATION] ?? 0;
    if (!$menu_id) return null;
    $items = wp_get_nav_menu_items($menu_id);
    if (!is_array($items) || !$items) return null;
    $out = [];
    foreach ($items as $item) {
        if ((int) $item->menu_item_parent !== 0) continue;  // the header has one level
        $label = trim(wp_strip_all_tags((string) $item->title));
        if ($label === '') continue;
        $out[] = ['label' => $label, 'href' => stripline_menu_href((string) $item->url)];
    }
    return $out ?: null;
}

/**
 * An item's address on the Next.js site: a link to this WordPress (a page or a custom link typed with the CMS
 * host) becomes its path; links to other sites, mailto: and tel: stay as they are.
 */
function stripline_menu_href(string $url): string {
    $url = trim($url);
    if ($url === '' || $url === '#') return '/';
    if ($url[0] === '/' || preg_match('/^(mailto|tel):/i', $url)) return $url;
    $host = wp_parse_url($url, PHP_URL_HOST);
    $hosts = array_filter([wp_parse_url(home_url(), PHP_URL_HOST), wp_parse_url(stripline_get_connection()['next_url'] ?: STRIPLINE_SITE_URL, PHP_URL_HOST)]);
    $bare = fn($h) => preg_replace('/^www\./', '', strtolower((string) $h));
    if ($host && in_array($bare($host), array_map($bare, $hosts), true)) {
        $path = (string) wp_parse_url($url, PHP_URL_PATH);
        $query = wp_parse_url($url, PHP_URL_QUERY);
        $frag = wp_parse_url($url, PHP_URL_FRAGMENT);
        return ($path !== '' ? $path : '/') . ($query ? "?$query" : '') . ($frag ? "#$frag" : '');
    }
    return $url;
}

/**
 * Once: build the menu from what the header shows today (the old field, with the home and catalog items the
 * site used to add itself) and set it at the location, so moving to the menu changes nothing on the site.
 */
add_action('admin_init', function () {
    if (!get_option('stripline_menu_seeded') && current_user_can('edit_theme_options')) stripline_menu_seed();
});

/** Also run by tools/deploy-plugin.sh (wp eval) right after a deploy. */
function stripline_menu_seed(): void {
    if (get_option('stripline_menu_seeded')) return;
    update_option('stripline_menu_seeded', 1, false);
    $locations = get_nav_menu_locations();
    if (!empty($locations[STRIPLINE_MENU_LOCATION])) return;

    $saved = get_option(STRIPLINE_OPT, []);
    $raw = is_array($saved) ? (string) ($saved['nav_links'] ?? '') : '';
    $links = $raw !== '' ? array_map(fn($c) => ['label' => $c[0], 'href' => $c[1] ?? '/'], stripline_cells($raw)) : [
        ['label' => 'אודות', 'href' => '/about'],
        ['label' => 'משפחות מוצרים', 'href' => '/products'],
        ['label' => 'פרויקטים', 'href' => '/projects'],
        ['label' => 'דברו איתנו', 'href' => '/contact'],
    ];
    $hrefs = array_column($links, 'href');
    if (!in_array('/catalog', $hrefs, true)) {
        $at = array_search('/contact', $hrefs, true);
        $item = ['label' => 'קטלוג', 'href' => '/catalog'];
        if ($at === false) $links[] = $item;
        else array_splice($links, $at, 0, [$item]);
    }
    if (!in_array('/', array_column($links, 'href'), true)) array_unshift($links, ['label' => 'דף הבית', 'href' => '/']);

    $name = 'תפריט עליון';
    $existing = wp_get_nav_menu_object($name);
    $menu_id = $existing ? (int) $existing->term_id : wp_create_nav_menu($name);
    if (is_wp_error($menu_id) || !$menu_id) return;
    if (!$existing) {
        foreach ($links as $l) {
            wp_update_nav_menu_item($menu_id, 0, [
                'menu-item-title'  => $l['label'],
                'menu-item-url'    => $l['href'],
                'menu-item-type'   => 'custom',
                'menu-item-status' => 'publish',
            ]);
        }
    }
    $locations[STRIPLINE_MENU_LOCATION] = $menu_id;
    set_theme_mod('nav_menu_locations', $locations);
    stripline_revalidate(['settings']);
}

// The site refreshes as soon as the menu, its items or its location change: once per save, at its end.
function stripline_menu_changed(): void {
    static $queued = false;
    if ($queued) return;
    $queued = true;
    add_action('shutdown', fn() => stripline_revalidate(['settings']));
}
foreach (['wp_update_nav_menu', 'wp_delete_nav_menu', 'wp_add_nav_menu_item', 'wp_update_nav_menu_item'] as $h) {
    add_action($h, 'stripline_menu_changed');
}
add_action('update_option_theme_mods_' . get_option('stylesheet'), 'stripline_menu_changed');

/** A note on the old field: the menu is edited under מראה ← תפריטים now. */
add_filter('stripline_settings_fields', function (array $fields) {
    if (is_admin() && isset($fields['nav_links']) && stripline_menu_links() !== null) {
        $fields['nav_links']['label'] = 'תפריט עליון – לא בשימוש: התפריט נערך עכשיו במראה ← תפריטים ("תפריט עליון")';
    }
    return $fields;
});
