"""Restricted price-list configuration and Woo product metadata handling."""
import frappe
from .domain import money

B2B_PRICE_KEY = '_ws_b2b_price'


def b2b_enabled(config):
    return str(getattr(config, 'sync_b2b_prices', 0)) == '1'


def b2b_price_list(config):
    if not b2b_enabled(config):
        return None
    name = getattr(config, 'b2b_price_list', None)
    if not name or name == config.price_list:
        raise ValueError('Choose a B2B price list separate from the public price list')
    row = frappe.db.get_value('Price List', name,
        ['currency', 'enabled', 'selling', 'only_for_verified_customers'], as_dict=True)
    if not row or not row.enabled or not row.selling or not row.only_for_verified_customers or row.currency != config.currency:
        raise ValueError('Choose an enabled verified-customer selling price list in the connector currency')
    return name


def b2b_metadata(product):
    rows = product.get('meta_data')
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise ValueError('Woo did not return readable metadata; B2B export was stopped')
    matches = [row for row in rows if row.get('key') == B2B_PRICE_KEY]
    if len(matches) > 1:
        raise ValueError('Woo has duplicate B2B price fields; review the product')
    if matches and not matches[0].get('id'):
        raise ValueError('Woo did not return the existing B2B field ID')
    return matches[0] if matches else {}


def b2b_value(product):
    value = b2b_metadata(product).get('value')
    if value is not None and value != '':
        try:
            return money(value)
        except ValueError:
            return None
