-- Count-based stock units must use whole quantities. Existing stock/ledger rows remain intact.
CREATE OR REPLACE FUNCTION beautycore_inventory_convert(p_quantity numeric,p_from text,p_to text) RETURNS numeric LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE value numeric;
BEGIN
 IF p_quantity<0 OR p_quantity>1000000 OR p_quantity<>round(p_quantity,3) THEN RAISE EXCEPTION 'invalid_quantity' USING ERRCODE='22023';END IF;
 IF p_from IN ('piece','pair','bottle','tube','pack','set','application') AND p_quantity<>trunc(p_quantity) THEN RAISE EXCEPTION 'whole_stock_quantity' USING ERRCODE='22023';END IF;
 IF p_from=p_to THEN value:=p_quantity;
 ELSIF (p_from,p_to) IN (('l','ml'),('kg','g')) THEN value:=p_quantity*1000;
 ELSIF (p_from,p_to) IN (('ml','l'),('g','kg')) THEN value:=p_quantity/1000;
 ELSE RAISE EXCEPTION 'unit_mismatch' USING ERRCODE='22023';END IF;
 IF value<>round(value,3) THEN RAISE EXCEPTION 'quantity_precision' USING ERRCODE='22023';END IF;
 RETURN value;
END $$;
