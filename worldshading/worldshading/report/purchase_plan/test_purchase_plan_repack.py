# -*- coding: utf-8 -*-
from __future__ import unicode_literals

import unittest

import frappe

from worldshading.worldshading.report.purchase_plan import purchase_plan


class TestPurchasePlanRepackAlternatives(unittest.TestCase):
	def setUp(self):
		self.original_get_all = purchase_plan.frappe.get_all

	def tearDown(self):
		purchase_plan.frappe.get_all = self.original_get_all

	def test_oldest_rule_is_used_and_alternative_is_exposed(self):
		def fake_get_all(doctype, filters=None, fields=None,
				order_by=None, limit_page_length=None):
			if doctype == 'Repack Production Rule':
				self.assertEqual(order_by, 'creation asc, name asc')
				return [
					frappe._dict({
						'name': 'Repack-KM3004',
						'creation': '2025-05-11 10:00:00'
					}),
					frappe._dict({
						'name': 'Repack-KM3004-1',
						'creation': '2026-10-17 10:00:00'
					})
				]
			if doctype == 'Source Item':
				return [
					frappe._dict({
						'parent': 'Repack-KM3004',
						'item_code': 'K3004',
						'qty': 1
					}),
					frappe._dict({
						'parent': 'Repack-KM3004-1',
						'item_code': 'HA2004',
						'qty': 2
					})
				]
			if doctype == 'Target Item':
				return [
					frappe._dict({
						'parent': 'Repack-KM3004',
						'item_code': 'KM3004',
						'qty': 50
					}),
					frappe._dict({
						'parent': 'Repack-KM3004-1',
						'item_code': 'KM3004',
						'qty': 50
					})
				]
			raise AssertionError('Unexpected DocType: {0}'.format(doctype))

		purchase_plan.frappe.get_all = fake_get_all

		context = purchase_plan.get_repack_context(['KM3004'])

		self.assertEqual(context['purchase_item_codes'], ['K3004'])
		self.assertEqual(context['target_to_sources']['KM3004'], [{
			'item_code': 'K3004',
			'ratio': 0.02,
			'rule': 'Repack-KM3004'
		}])
		self.assertEqual(
			[rule['name'] for rule in context['repack_rules']],
			['Repack-KM3004']
		)
		alternative_detail = context['repack_alternatives_by_source']['K3004']
		self.assertIn('KM3004', alternative_detail)
		self.assertIn('Repack-KM3004', alternative_detail)
		self.assertIn('K3004', alternative_detail)
		self.assertIn('Repack-KM3004-1', alternative_detail)
		self.assertIn('HA2004', alternative_detail)

	def test_roll_to_roll_correction_does_not_pass_cut_sales_or_stock_upstream(self):
		rules = [
			('Roll correction', [('D2245', 'Roll', 3)], [('D2242', 'Roll', 3)]),
			('Cut D2242', [('D2242', 'Roll', 1)], [('DM2242', 'Meter', 60)]),
			('Cut D2245', [('D2245', 'Roll', 1)], [('DM2245', 'Meter', 60)]),
			('Meter conversion', [('M1', 'Meter', 2)], [('M2', 'Meter', 2)]),
			('Mixed outputs', [('R1', 'Roll', 1)], [('R2', 'Roll', 1), ('M3', 'Meter', 5)]),
		]

		def fake_get_all(doctype, **kwargs):
			if doctype == 'Repack Production Rule':
				return [frappe._dict(name=name) for name, _, _ in rules]
			side = {'Source Item': 1, 'Target Item': 2}[doctype]
			return [
				frappe._dict(parent=rule[0], item_code=item, uom=uom, qty=qty)
				for rule in rules for item, uom, qty in rule[side]
			]

		purchase_plan.frappe.get_all = fake_get_all
		context = purchase_plan.get_repack_context(['D2242', 'D2245', 'M2', 'R2'])
		self.assertEqual(context['purchase_item_codes'], ['D2242', 'D2245', 'M1', 'R1'])
		self.assertEqual(
			[rule['name'] for rule in context['repack_rules']],
			['Cut D2242', 'Cut D2245', 'Meter conversion', 'Mixed outputs']
		)
		for dm2242_qty, dm2245_qty in [(14, 49.08), (198.95, 120)]:
			quantities, origins = purchase_plan.convert_repack_batch_values(
				{'DM2242': dm2242_qty, 'DM2245': dm2245_qty}, context['repack_rules']
			)
			self.assertAlmostEqual(quantities['D2245'], dm2245_qty / 60)
			self.assertEqual(origins['D2245'], {'DM2245'})
			self.assertAlmostEqual(quantities['D2242'], dm2242_qty / 60)
			self.assertEqual(origins['D2242'], {'DM2242'})


if __name__ == '__main__':
	unittest.main()
