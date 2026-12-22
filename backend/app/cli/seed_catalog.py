"""
Idempotent Catalog Seed Script
------------------------------
Seeds the initial NUVEE categories and 13 footwear products (with colour variants,
local /images/... paths, and size stock) into PostgreSQL if not already present.

Usage (from backend/):
  python -m app.cli.seed_catalog
"""

from datetime import date
from sqlalchemy import select
from app.core.database import SessionLocal
from app.models.order import Offer
from app.models.catalog import (
    Category,
    Product,
    ProductColor,
    ProductImage,
    ProductVariant,
)

CATEGORIES = [
    ('Sneakers', 'Men', 'Sculpted low-tops and architectural court silhouettes.', '/images/categories/kids-sneakers.jpg'),
    ('Running Shoes', 'Men', 'Lightweight technical knit with responsive cushioning.', '/images/homepage/segment-men.jpg'),
    ('Formal Shoes', 'Men', 'Hand-burnished calfskin Oxfords and structured Derbies.', '/images/categories/men-formal.jpg'),
    ('Casual Shoes', 'Men', 'Effortless suede loafers and everyday slip-ons.', '/images/categories/men-formal.jpg'),
    ('Sandals', 'Men', 'Contoured leather slides for warm-weather poise.', '/images/categories/women-sandals.jpg'),
    ('Heels', 'Women', 'Architectural stilettos and sculpted kitten heels.', '/images/categories/women-heels.jpg'),
    ('Flats', 'Women', 'Supple nappa ballerinas and pointed mules.', '/images/categories/women-heels.jpg'),
    ('Sneakers', 'Women', 'Elevated monochrome trainers with tonal stitching.', '/images/categories/kids-sneakers.jpg'),
    ('Casual Shoes', 'Women', 'Relaxed suede moccasins and tailored loafers.', '/images/categories/men-formal.jpg'),
    ('Sandals', 'Women', 'Minimalist strappy silhouettes in Italian leather.', '/images/categories/women-sandals.jpg'),
    ('School Shoes', 'Kids', 'Durable polished leather built for all-day comfort.', '/images/categories/men-formal.jpg'),
    ('Casual Sneakers', 'Kids', 'Featherlight cushioned sneakers for active days.', '/images/categories/kids-sneakers.jpg'),
    ('Sandals', 'Kids', 'Breathable soft-strap sandals with secure grip.', '/images/categories/women-sandals.jpg'),
]

PRODUCTS = [
    {
        'sku': 'NUV-MSN-01',
        'name': 'Valence Court Low',
        'subtitle': 'Full-Grain Italian Calfskin Sneaker',
        'segment': 'Men',
        'category': 'Sneakers',
        'collection': 'Atelier Essentials',
        'description': 'Crafted from supple full-grain calfskin with a tonal cupsole and hand-painted edges.',
        'materials': '100% Italian Calfskin Upper, Vegetable-Tanned Lining, Margom Rubber Sole',
        'price_cents': 29500,
        'discount_percent': 0,
        'is_new_arrival': True,
        'is_trending': True,
        'is_best_seller': True,
        'sizes': ['7', '8', '9', '10', '11'],
        'colors': [
            ('Cream', '#F5E8D0', []),
            ('Obsidian', '#1B1717', []),
            ('Bordeaux', '#4C020F', []),
        ],
    },
    {
        'sku': 'NUV-MRN-02',
        'name': 'Strata Aero Runner',
        'subtitle': 'Technical Knit Performance Silhouette',
        'segment': 'Men',
        'category': 'Running Shoes',
        'collection': 'Kinetic Studio',
        'description': 'Engineered for effortless urban velocity with breathable micro-knit paneling.',
        'materials': 'Engineered Mesh, Nubuck Overlays, Dual-Density EVA',
        'price_cents': 24000,
        'discount_percent': 15,
        'is_new_arrival': False,
        'is_trending': True,
        'is_best_seller': True,
        'sizes': ['7', '8', '9', '10', '11'],
        'colors': [
            ('Crimson', '#760D21', []),
            ('Charcoal', '#2D2A2B', []),
        ],
    },
    {
        'sku': 'NUV-MFM-03',
        'name': 'Montclair Wholecut Oxford',
        'subtitle': 'Goodyear-Welted Dress Shoe',
        'segment': 'Men',
        'category': 'Formal Shoes',
        'collection': 'Noire Heritage',
        'description': 'Cut from a single piece of French box calfskin with minimal seaming.',
        'materials': 'French Box Calfskin, Goodyear Welted Oak-Bark Leather Sole',
        'price_cents': 42000,
        'discount_percent': 0,
        'is_new_arrival': False,
        'is_trending': False,
        'is_best_seller': True,
        'sizes': ['7', '8', '9', '10', '11'],
        'colors': [
            ('Espresso', '#4D1315', ['/images/products/men/montclair-wholecut-oxford/espresso/side.jpg']),
            ('Obsidian', '#181414', []),
        ],
    },
    {
        'sku': 'NUV-MCS-04',
        'name': 'Sienna Suede Loafer',
        'subtitle': 'Unlined Penny Slip-On',
        'segment': 'Men',
        'category': 'Casual Shoes',
        'collection': 'Atelier Essentials',
        'description': 'Water-repellent Italian split suede with a flexible Blake-stitched construction.',
        'materials': 'Water-Repellent Italian Suede, Cushioned Kidskin Footbed',
        'price_cents': 26500,
        'discount_percent': 10,
        'is_new_arrival': True,
        'is_trending': False,
        'is_best_seller': False,
        'sizes': ['7', '8', '9', '10', '11'],
        'colors': [
            ('Chestnut', '#6B3626', ['/images/products/men/sienna-suede-loafer/chestnut/side.png', '/images/products/men/sienna-suede-loafer/chestnut/top.png']),
            ('Sand', '#CBB69D', ['/images/products/men/sienna-suede-loafer/sand/side.png']),
        ],
    },
    {
        'sku': 'NUV-MSD-05',
        'name': 'Riviera Cross Slide',
        'subtitle': 'Molded Calfskin Resort Sandal',
        'segment': 'Men',
        'category': 'Sandals',
        'collection': 'Solstice',
        'description': 'Wide cross-over leather straps set atop an anatomically sculpted suede-lined footbed.',
        'materials': 'Vegetable-Tanned Calfskin, Cork-Latex Footbed',
        'price_cents': 17500,
        'discount_percent': 0,
        'is_new_arrival': False,
        'is_trending': False,
        'is_best_seller': False,
        'sizes': ['7', '8', '9', '10', '11'],
        'colors': [
            ('Chocolate', '#4D1315', ['/images/products/men/riviera-cross-slide/chocolate/side.jpg']),
            ('Obsidian', '#1B1717', []),
        ],
    },
    {
        'sku': 'NUV-WHL-01',
        'name': 'Celeste Sculpted Mule',
        'subtitle': 'Architectural 75mm Stiletto Heel',
        'segment': 'Women',
        'category': 'Heels',
        'collection': 'Noire Heritage',
        'description': 'Defined by a razor-sharp pointed toe and a flared architectural heel.',
        'materials': 'Brushed Calfskin, Kidskin Lining, Buffed Leather Sole',
        'price_cents': 34000,
        'discount_percent': 0,
        'is_new_arrival': True,
        'is_trending': True,
        'is_best_seller': True,
        'sizes': ['5', '6', '7', '8', '9'],
        'colors': [
            ('Cherry', '#4C020F', []),
            ('Cream', '#F5E8D0', ['/images/products/women/celeste-sculpted-mule/cream/side.png']),
            ('Obsidian', '#181414', []),
        ],
    },
    {
        'sku': 'NUV-WFL-02',
        'name': 'Margot Nappa Ballerina',
        'subtitle': 'Square-Toe Ballet Flat',
        'segment': 'Women',
        'category': 'Flats',
        'collection': 'Atelier Essentials',
        'description': 'Glove-soft nappa leather with a delicate grosgrain trim and memory-foam arch support.',
        'materials': 'Lambskin Nappa Upper, Cushioned Leather Insole',
        'price_cents': 22500,
        'discount_percent': 10,
        'is_new_arrival': True,
        'is_trending': False,
        'is_best_seller': True,
        'sizes': ['5', '6', '7', '8', '9'],
        'colors': [
            ('Cream', '#F5E8D0', []),
            ('Chocolate', '#4D1315', []),
        ],
    },
    {
        'sku': 'NUV-WSN-03',
        'name': 'Aurelia Platform Trainer',
        'subtitle': 'Minimalist Leather Sneaker',
        'segment': 'Women',
        'category': 'Sneakers',
        'collection': 'Kinetic Studio',
        'description': 'Subtle 35mm tonal platform sole paired with crisp perforated leather panels.',
        'materials': 'Full-Grain Calfskin, Recycled Rubber Platform Sole',
        'price_cents': 25500,
        'discount_percent': 0,
        'is_new_arrival': False,
        'is_trending': True,
        'is_best_seller': True,
        'sizes': ['5', '6', '7', '8', '9'],
        'colors': [
            ('Ivory', '#FAF6EE', []),
            ('Rosewood', '#7A3E42', []),
        ],
    },
    {
        'sku': 'NUV-WCS-04',
        'name': 'Vespera Tailored Loafer',
        'subtitle': 'Soft-Heel Convertible Loafer',
        'segment': 'Women',
        'category': 'Casual Shoes',
        'collection': 'Atelier Essentials',
        'description': 'Designed with a collapsible heel counter so it wears as a loafer or mule.',
        'materials': 'Supple Calfskin, Hand-Stitched Apron Toe, Leather Outsole',
        'price_cents': 27000,
        'discount_percent': 15,
        'is_new_arrival': False,
        'is_trending': False,
        'is_best_seller': False,
        'sizes': ['5', '6', '7', '8', '9'],
        'colors': [
            ('Bordeaux', '#4C020F', []),
            ('Sand', '#D8C5AA', []),
        ],
    },
    {
        'sku': 'NUV-WSD-05',
        'name': 'Lumina Strappy Sandal',
        'subtitle': 'Minimalist Ankle-Tie Flat Sandal',
        'segment': 'Women',
        'category': 'Sandals',
        'collection': 'Solstice',
        'description': 'Delicate tubular straps wrap cleanly around the ankle on a padded square-toe sole.',
        'materials': 'Italian Goat Leather, Padded Calfskin Footbed',
        'price_cents': 18500,
        'discount_percent': 0,
        'is_new_arrival': True,
        'is_trending': False,
        'is_best_seller': False,
        'sizes': ['5', '6', '7', '8', '9'],
        'colors': [
            ('Cream', '#F5E8D0', []),
            ('Chocolate', '#4D1315', ['/images/products/women/lumina-strappy-sandal/chocolate/side.jpg']),
        ],
    },
    {
        'sku': 'NUV-KSC-01',
        'name': 'Academy Junior Derby',
        'subtitle': 'Scuff-Resistant Leather School Shoe',
        'segment': 'Kids',
        'category': 'School Shoes',
        'collection': 'Junior Atelier',
        'description': 'Reinforced toe cap and breathable antimicrobial lining for all-day school comfort.',
        'materials': 'Coated Full-Grain Leather, Non-Marking Flex Rubber Sole',
        'price_cents': 11500,
        'discount_percent': 0,
        'is_new_arrival': False,
        'is_trending': False,
        'is_best_seller': True,
        'sizes': ['1Y', '2Y', '3Y', '4Y', '5Y'],
        'colors': [
            ('Obsidian', '#181414', []),
            ('Espresso', '#4D1315', ['/images/products/kids/academy-junior-derby/espresso/side.png']),
        ],
    },
    {
        'sku': 'NUV-KSN-02',
        'name': 'Tempo Junior Court',
        'subtitle': 'Lightweight Everyday Sneaker',
        'segment': 'Kids',
        'category': 'Casual Sneakers',
        'collection': 'Junior Atelier',
        'description': 'Easy entry with a supportive heel counter and plush cushioned collar.',
        'materials': 'Soft Pebbled Leather, Cushioned EVA Midsole',
        'price_cents': 12500,
        'discount_percent': 10,
        'is_new_arrival': True,
        'is_trending': True,
        'is_best_seller': False,
        'sizes': ['1Y', '2Y', '3Y', '4Y', '5Y'],
        'colors': [
            ('Cream', '#F5E8D0', ['/images/products/kids/tempo-junior-court/cream/side.jpg']),
            ('Cherry', '#4C020F', []),
        ],
    },
    {
        'sku': 'NUV-KSD-03',
        'name': 'Soleil Junior Sandal',
        'subtitle': 'Soft-Strap Play Sandal',
        'segment': 'Kids',
        'category': 'Sandals',
        'collection': 'Solstice',
        'description': 'Dual-adjustable leather straps with a contoured footbed and high-traction tread.',
        'materials': 'Supple Nubuck, Contoured Microfiber Footbed',
        'price_cents': 8900,
        'discount_percent': 0,
        'is_new_arrival': False,
        'is_trending': False,
        'is_best_seller': False,
        'sizes': ['1Y', '2Y', '3Y', '4Y', '5Y'],
        'colors': [
            ('Sand', '#D8C5AA', []),
            ('Chocolate', '#4D1315', []),
        ],
    },
]


def seed() -> None:
    with SessionLocal() as db:
        cat_map: dict[tuple[str, str], Category] = {}
        for name, segment, desc, img in CATEGORIES:
            cat = db.scalar(
                select(Category).where(Category.name == name, Category.segment == segment)
            )
            if not cat:
                cat = Category(
                    name=name,
                    segment=segment,
                    description=desc,
                    image_url=img,
                    is_active=True,
                )
                db.add(cat)
                db.flush()
            cat_map[(name, segment)] = cat

        created_count = 0
        for item in PRODUCTS:
            existing = db.scalar(select(Product).where(Product.sku == item['sku']))
            if existing:
                continue

            cat = cat_map[(item['category'], item['segment'])]
            product = Product(
                sku=item['sku'],
                name=item['name'],
                subtitle=item['subtitle'],
                segment=item['segment'],
                category_id=cat.id,
                collection=item['collection'],
                description=item['description'],
                materials=item['materials'],
                price_cents=item['price_cents'],
                discount_percent=item['discount_percent'],
                is_available=True,
                is_new_arrival=item['is_new_arrival'],
                is_trending=item['is_trending'],
                is_best_seller=item['is_best_seller'],
            )
            db.add(product)
            db.flush()

            for c_idx, (c_name, c_hex, c_imgs) in enumerate(item['colors']):
                color = ProductColor(
                    product_id=product.id,
                    name=c_name,
                    hex=c_hex,
                    sort_order=c_idx,
                )
                db.add(color)
                db.flush()

                for i_idx, url in enumerate(c_imgs):
                    db.add(
                        ProductImage(
                            color_id=color.id,
                            url=url,
                            view_type='side' if i_idx == 0 else 'top',
                            sort_order=i_idx,
                        )
                    )

                for s_idx, size in enumerate(item['sizes']):
                    stock = 0 if s_idx == 2 else 6
                    db.add(
                        ProductVariant(
                            product_id=product.id,
                            color_id=color.id,
                            size=size,
                            stock=stock,
                        )
                    )
            created_count += 1

        db.commit()
        print(f'Seed complete: {created_count} new products inserted.')

        default_offers = [
            ('NUVEE10', 'Atelier Welcome', '10% privilege on your first NUVEE order over $150.', 10, 15000, date(2027, 3, 31)),
            ('CHERRY20', 'Private Archive Event', '20% off orders above $400 across all full-price collections.', 20, 40000, date(2027, 1, 31)),
        ]
        for code, title, desc, pct, min_cents, exp in default_offers:
            if not db.scalar(select(Offer).where(Offer.code == code)):
                db.add(
                    Offer(
                        code=code,
                        title=title,
                        description=desc,
                        discount_percent=pct,
                        min_order_cents=min_cents,
                        is_active=True,
                        expires_at=exp,
                    )
                )
        db.commit()


if __name__ == '__main__':
    seed()
