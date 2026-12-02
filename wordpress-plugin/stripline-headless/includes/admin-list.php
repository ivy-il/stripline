<?php
if (!defined('ABSPATH')) exit;

/*
 * The products list in WordPress (מוצרים STRIPLINE), rejects doc section 13:
 *  - the search looks in the name shown on the site (and the English name, subtitle and internal code), matches part
 *    of a word, and ignores how the geresh is written (ג׳ט, ג'ט, ג’ט and גט find the same product);
 *  - a line above the list says which filters are active and how many products they leave;
 *  - columns for the publishing status and the two catalogue switches.
 */

/** Quote marks the search ignores: Hebrew geresh and gershayim, straight and curly quotes, backtick and acute. */
function stripline_quote_chars(): array {
    return ["\u{05F3}", "\u{05F4}", "'", '"', "\u{2018}", "\u{2019}", "\u{201A}", "\u{201B}", "\u{201C}", "\u{201D}", "\u{201E}", '`', "\u{00B4}"];
}

function stripline_search_norm(string $s): string {
    $s = str_replace(stripline_quote_chars(), '', $s);
    return trim(preg_replace('/\s+/u', ' ', mb_strtolower($s)));
}

/** A SQL expression: the column without quote marks, lower case. */
function stripline_sql_unquoted(string $col): string {
    $sql = $col;
    foreach (stripline_quote_chars() as $c) {
        $lit = $c === "'" ? 'CHAR(39)' : "'" . esc_sql($c) . "'";
        $sql = "REPLACE($sql, $lit, '')";
    }
    return "LOWER($sql)";
}

add_filter('posts_search', function ($search, $q) {
    if (!is_admin() || !$q->is_main_query() || $q->get('post_type') !== 'sl_product') return $search;
    $term = stripline_search_norm((string) $q->get('s'));
    if ($term === '') return $search;
    global $wpdb;
    $title = stripline_sql_unquoted("{$wpdb->posts}.post_title");
    $meta = stripline_sql_unquoted('slm.meta_value');
    $parts = [];
    foreach (explode(' ', $term) as $word) {
        $like = '%' . $wpdb->esc_like($word) . '%';
        $parts[] = $wpdb->prepare(
            "($title LIKE %s OR EXISTS (SELECT 1 FROM {$wpdb->postmeta} slm WHERE slm.post_id = {$wpdb->posts}.ID AND slm.meta_key IN ('name_he','name','subtitle_he','code') AND $meta LIKE %s))",
            $like, $like
        );
    }
    return ' AND (' . implode(' AND ', $parts) . ') ';
}, 10, 2);

/* Columns: publishing status and the two catalogues. */
add_filter('manage_sl_product_posts_columns', function ($cols) {
    $out = [];
    foreach ($cols as $k => $v) {
        $out[$k] = $v;
        if ($k === 'title') {
            $out['sl_status'] = 'סטטוס פרסום';
            $out['sl_catalogs'] = 'מוצג בקטלוגים';
        }
    }
    return $out;
});

add_action('manage_sl_product_posts_custom_column', function ($col, $id) {
    if ($col === 'sl_status') {
        $st = get_post_status_object(get_post_status($id));
        $published = get_post_status($id) === 'publish';
        echo '<span style="color:' . ($published ? '#007017' : '#b32d2e') . '">' . esc_html($st ? $st->label : get_post_status($id)) . '</span>';
        if (!$published) echo '<br><small>לא מופיע באתר</small>';
    }
    if ($col === 'sl_catalogs') {
        $tech = get_post_meta($id, 'show_technical', true) !== '0';
        $book = get_post_meta($id, 'show_book', true) !== '0';
        echo 'טכני: ' . ($tech ? 'כן' : '<b>לא</b>') . '<br>מדפדף: ' . ($book ? 'כן' : '<b>לא</b>');
    }
}, 10, 2);

/* The active filters, above the list. */
add_action('admin_notices', function () {
    global $pagenow, $wp_query;
    if ($pagenow !== 'edit.php' || ($_GET['post_type'] ?? '') !== 'sl_product') return;
    $active = [];
    $s = trim((string) wp_unslash($_GET['s'] ?? ''));
    if ($s !== '') $active[] = 'חיפוש: „' . esc_html($s) . '”';
    $fam = sanitize_title(wp_unslash($_GET['sl_family'] ?? ''));
    if ($fam !== '') {
        $t = get_term_by('slug', $fam, 'sl_family');
        $active[] = 'משפחה: ' . esc_html($t ? $t->name : $fam);
    }
    $status = sanitize_key($_GET['post_status'] ?? '');
    if ($status !== '' && $status !== 'all') {
        $o = get_post_status_object($status);
        $active[] = 'סטטוס: ' . esc_html($o ? $o->label : $status);
    }
    $m = sanitize_text_field(wp_unslash($_GET['m'] ?? ''));
    if ($m !== '' && $m !== '0') $active[] = 'חודש: ' . esc_html($m);
    if (!$active) return;
    $count = isset($wp_query->found_posts) ? (int) $wp_query->found_posts : 0;
    $clear = admin_url('edit.php?post_type=sl_product');
    echo '<div class="notice notice-info"><p><strong>מסננים פעילים:</strong> ' . implode(' · ', $active)
        . ' · נמצאו ' . $count . ' מוצרים (כולל טיוטות). <a href="' . esc_url($clear) . '">ניקוי כל המסננים</a></p>'
        . '<p style="margin-top:0;color:#646970">מוצר שנמצא במשפחה ולא מופיע כאן: בדקו שהוא לא מסונן בסטטוס, בחודש או במשפחה אחרת. החיפוש מוצא חלק משם המוצר, גם בלי גרש.</p></div>';
});
