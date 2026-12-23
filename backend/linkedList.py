from backend.moves import getInverseMove


# Node in a doubly linked list representing one cube move
class MoveNode:
    def __init__(self, move):
        self.move = move
        self.prev = None
        self.next = None


# Doubly linked list that stores the player's move history
class MoveHistory:
    def __init__(self):
        self.head = None
        self.tail = None
        self.current = None
        self.size = 0

    # Add a new move after current (drops any old redo branch if we had undone)
    def addMove(self, move):
        node = MoveNode(move)

        if self.current is None:
            # Either list was empty or everything was undone
            self.head = node
            self.tail = node
            self.current = node
            self.size = 1
            return

        # Drop any redo nodes that come after current
        dropped = 0
        temp = self.current.next
        while temp is not None:
            dropped += 1
            temp = temp.next

        self.current.next = node
        node.prev = self.current
        self.tail = node
        self.current = node
        self.size = self.size - dropped + 1

    # Check if there is a move that can be undone
    def canUndo(self):
        return self.current is not None

    # Check if there is a previously undone move that can be redone
    def canRedo(self):
        if self.head is None:
            return False
        if self.current is None:
            return True
        return self.current.next is not None

    # Step back one move and return the inverse move needed to revert the cube
    def undo(self):
        if not self.canUndo():
            return None

        undoneMove = self.current.move
        self.current = self.current.prev
        return getInverseMove(undoneMove)

    # Step forward one move and return the move to re-apply to the cube
    def redo(self):
        if not self.canRedo():
            return None

        if self.current is None:
            self.current = self.head
        else:
            self.current = self.current.next

        return self.current.move

    # Return only the active moves from head up to current
    def getActiveMoves(self):
        if self.current is None:
            return []

        moves = []
        node = self.head
        while node is not None:
            moves.append(node.move)
            if node is self.current:
                break
            node = node.next
        return moves

    # Return the move at the current position, or None if empty
    def getCurrentMove(self):
        if self.current is None:
            return None
        return self.current.move

    # Return total number of moves stored in the list
    def getSize(self):
        return self.size

    # Check if the history has no moves
    def isEmpty(self):
        return self.head is None

    # Remove all moves from history
    def clear(self):
        self.head = None
        self.tail = None
        self.current = None
        self.size = 0

    # Walk from head to tail and return all moves as a plain list
    def toList(self):
        moves = []
        node = self.head
        while node is not None:
            moves.append(node.move)
            node = node.next
        return moves


if __name__ == "__main__":
    history = MoveHistory()
    assert history.isEmpty()
    assert history.getSize() == 0
    assert history.getCurrentMove() is None

    history.addMove("R")
    history.addMove("U")
    history.addMove("R'")
    assert not history.isEmpty()
    assert history.getSize() == 3
    assert history.getCurrentMove() == "R'"
    assert history.toList() == ["R", "U", "R'"]

    history.clear()
    assert history.isEmpty()
    assert history.toList() == []

    # Check undo and redo behavior
    history.addMove("R")
    history.addMove("U")
    history.addMove("F2")
    assert history.canUndo()
    assert not history.canRedo()

    assert history.undo() == "F2"
    assert history.undo() == "U'"
    assert history.getActiveMoves() == ["R"]
    assert history.canRedo()

    assert history.redo() == "U"
    assert history.getActiveMoves() == ["R", "U"]

    # Adding a new move after undo should drop the old redo branch ("F2")
    history.addMove("L'")
    assert not history.canRedo()
    assert history.toList() == ["R", "U", "L'"]
    assert history.getSize() == 3

    # Undo all the way to the beginning and redo back
    assert history.undo() == "L"
    assert history.undo() == "U'"
    assert history.undo() == "R'"
    assert not history.canUndo()
    assert history.undo() is None
    assert history.getActiveMoves() == []
    assert history.canRedo()
    assert history.redo() == "R"

    print("Linked list history checks OK")
